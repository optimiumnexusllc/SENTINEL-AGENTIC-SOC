import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { DbService } from '../db/db.service';
import { priorityScore, SLA_DAYS, type Criticality, type Exposure } from '../content/priority';
import { SoarService } from '../soar/soar.service';
import { normalize, type WazuhAlert } from './wazuh.adapter';

export interface IngestResult {
  accepted: true;
  kind: 'vulnerability' | 'incident';
  id: string;
  band?: string;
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

  async ingest(alert: WazuhAlert): Promise<IngestResult> {
    const finding = normalize(alert);
    if (!finding.agentId) throw new BadRequestException('agent.id requis');

    const agent = await this.db.resolveAgent(finding.agentId);
    if (!agent) throw new NotFoundException('agent inconnu'); // pas de tenant résolu

    return this.db.withTenant(agent.tenant, async (c) => {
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
        return { accepted: true, kind: 'vulnerability', id: r.rows[0].id, band };
      }

      const r = await c.query<{ id: string }>(
        `INSERT INTO incident (tenant_id, ref, severity, aware_at, personal_data)
         VALUES ($1, $2, $3, now(), $4) RETURNING id`,
        [agent.tenant, finding.ref, finding.severity, finding.personalData],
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
      return { accepted: true, kind: 'incident', id: r.rows[0].id };
    });
  }
}
