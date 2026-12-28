import { createHash } from 'node:crypto';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { DbService } from '../db/db.service';
import { priorityScore, SLA_DAYS, type Criticality, type Exposure } from '../content/priority';
import { ackMinutesFor } from '../incidents/incident-sla';
import { resolutionMinutesFor } from '../incidents/incident-lifecycle';
import { SoarService } from '../soar/soar.service';
import { normalize, type WazuhAlert } from './wazuh.adapter';

export interface IngestResult {
  accepted: true;
  kind: 'vulnerability' | 'incident';
  id: string;
  band?: string;
  replayed: boolean; // true = redélivrance reconnue, aucun nouveau traitement
}

interface ReceiptRow {
  kind: 'vulnerability' | 'incident';
  result_id: string;
  band: string | null;
}

/**
 * Clé d'idempotence par défaut quand l'appelant n'envoie pas d'en-tête
 * `Idempotency-Key` : SHA-256 du payload brut. Deux livraisons du MÊME payload
 * sont donc traitées comme un seul événement (dédoublonnage).
 */
export function alertIdempotencyKey(alert: WazuhAlert): string {
  return `sha256:${createHash('sha256').update(JSON.stringify(alert)).digest('hex')}`;
}

interface AssetCx {
  criticality: Criticality;
  exposure: Exposure;
  active: boolean;
}

/**
 * Ingestion d'une alerte Wazuh. Le tenant provient de l'AGENT (identité vérifiée
 * par l'agent-gateway puis mappée), jamais du jeton de l'appelant plateforme.
 * Toutes les écritures passent par withTenant() -> RLS.
 */
@Injectable()
export class WazuhService {
  constructor(
    private readonly db: DbService,
    private readonly soar: SoarService,
  ) {}

  async ingest(alert: WazuhAlert, idempotencyKey?: string): Promise<IngestResult> {
    const finding = normalize(alert);
    if (!finding.agentId) throw new BadRequestException('agent.id requis');

    const agent = await this.db.resolveAgent(finding.agentId);
    if (!agent) throw new NotFoundException('agent inconnu'); // pas de tenant résolu

    const idemKey = idempotencyKey ?? alertIdempotencyKey(alert);

    return this.db.withTenant(agent.tenant, async (c) => {
      // Pose la clé DANS la transaction. Conflit => déjà traité (ou en cours sur
      // une tx concurrente qui nous débloque en committant) => rejeu du résultat.
      const claim = await c.query(
        `INSERT INTO ingest_receipt (tenant_id, idem_key) VALUES (app_tenant(), $1)
         ON CONFLICT (tenant_id, idem_key) DO NOTHING RETURNING idem_key`,
        [idemKey],
      );
      if (claim.rows.length === 0) {
        const prev = await c.query<ReceiptRow>(
          'SELECT kind, result_id, band FROM ingest_receipt WHERE idem_key = $1',
          [idemKey],
        );
        const row = prev.rows[0];
        return { accepted: true, kind: row.kind, id: row.result_id, band: row.band ?? undefined, replayed: true };
      }

      const outcome = await this.process(c, agent, finding);
      await c.query('UPDATE ingest_receipt SET kind = $2, result_id = $3, band = $4 WHERE idem_key = $1', [
        idemKey,
        outcome.kind,
        outcome.id,
        outcome.band ?? null,
      ]);
      return { accepted: true, kind: outcome.kind, id: outcome.id, band: outcome.band, replayed: false };
    });
  }

  private async process(
    c: PoolClient,
    agent: { tenant: string; assetId: string | null },
    finding: ReturnType<typeof normalize>,
  ): Promise<{ kind: 'vulnerability' | 'incident'; id: string; band?: string }> {
    {
      if (finding.kind === 'vulnerability') {
        let cx: AssetCx = { criticality: 'moyenne', exposure: 'interne-etendu', active: true };
        if (agent.assetId) {
          const a = await c.query<AssetCx>(
            'SELECT criticality, exposure, active FROM asset WHERE id = $1',
            [agent.assetId],
          );
          if (a.rows.length > 0) cx = a.rows[0];
        }
        // Renseignement CTI (global, par CVE) : élève le facteur « exploit » et
        // peut déclencher l'override KEV + exposé Internet -> P1.
        const cti = finding.cve
          ? (await c.query<{ kev: boolean; exploited: boolean; epss: string | null }>(
              'SELECT kev, exploited, epss FROM cti_signal WHERE cve = $1',
              [finding.cve],
            )).rows[0]
          : undefined;
        const kev = cti?.kev ?? false;
        const epss = cti?.epss != null ? Number(cti.epss) : null;
        const { score, band } = priorityScore({
          cvss: finding.cvss,
          kev,
          exploited: cti?.exploited ?? false,
          epss,
          criticality: cx.criticality,
          exposure: cx.exposure,
          componentActive: cx.active,
        });
        const r = await c.query<{ id: string }>(
          `INSERT INTO vulnerability (tenant_id, asset_id, cve, cvss, epss, kev, score, band, sla_due)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now() + make_interval(days => $9))
           RETURNING id`,
          [agent.tenant, agent.assetId, finding.cve, finding.cvss, epss, kev, score, band, SLA_DAYS[band]],
        );
        await this.soar.persistOnClient(c, agent.tenant, {
          kind: 'vulnerability',
          ref: finding.ref,
          incidentId: null,
          ctx: {
            kind: 'vulnerability',
            severity: finding.severity,
            band,
            personalData: finding.personalData,
            ruleGroups: finding.ruleGroups,
            agentId: finding.agentId,
          },
        });
        return { kind: 'vulnerability', id: r.rows[0].id, band };
      }

      // ack_due = aware_at + délai d'acquittement ; resolution_due = aware_at +
      // délai de résolution, selon la gravité (SLA §10, cycle de vie case mgmt).
      const r = await c.query<{ id: string }>(
        `INSERT INTO incident (tenant_id, ref, severity, aware_at, ack_due, resolution_due, personal_data)
         VALUES ($1, $2, $3, now(), now() + make_interval(mins => $4), now() + make_interval(mins => $5), $6) RETURNING id`,
        [
          agent.tenant,
          finding.ref,
          finding.severity,
          ackMinutesFor(finding.severity),
          resolutionMinutesFor(finding.severity),
          finding.personalData,
        ],
      );
      await this.soar.persistOnClient(c, agent.tenant, {
        kind: 'incident',
        ref: finding.ref,
        incidentId: r.rows[0].id,
        ctx: {
          kind: 'incident',
          severity: finding.severity,
          personalData: finding.personalData,
          ruleGroups: finding.ruleGroups,
          agentId: finding.agentId,
        },
      });
      return { kind: 'incident', id: r.rows[0].id };
    }
  }
}
