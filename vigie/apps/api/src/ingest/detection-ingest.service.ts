import { Injectable, NotFoundException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { DbService } from '../db/db.service';
import { ackMinutesFor } from '../incidents/incident-sla';
import { resolutionMinutesFor } from '../incidents/incident-lifecycle';
import { SoarService } from '../soar/soar.service';
import { normalizeDetection, detectionIdempotencyKey, type DetectionEnvelope } from './detection.adapter';
import { summarizeAttackPersistence, type PersistenceDetection } from '../dashboard/attack-persistence';
import { summarizeAttackBreadth, type BreadthDetection } from '../dashboard/attack-breadth';
import { parseDetectionRef } from '../dashboard/detections';

export interface DetectionIngestResult {
  accepted: true;
  kind: 'incident';
  id: string;
  replayed: boolean; // true = redélivrance reconnue, aucun nouveau traitement
}

interface ReceiptRow {
  kind: 'vulnerability' | 'incident';
  result_id: string;
}

/**
 * Ingestion d'une DÉTECTION SENTINEL (corrélée, publiée sur detections.<tenant>).
 * Le tenant provient du slug porté par l'enveloppe, VALIDÉ contre le registre des
 * tenants (jamais du jeton de l'appelant plateforme) — même modèle de confiance que
 * l'ingestion Wazuh (tenant résolu depuis l'agent). Idempotent (ingest_receipt) ;
 * toutes les écritures passent par withTenant() -> RLS. Crée un incident et enrôle
 * un plan SOAR (le motif ATT&CK mappe le playbook, ex. pulvérisation -> pb-brute-force).
 */
@Injectable()
export class DetectionIngestService {
  constructor(
    private readonly db: DbService,
    private readonly soar: SoarService,
  ) {}

  async ingest(env: DetectionEnvelope, idempotencyKey?: string): Promise<DetectionIngestResult> {
    const finding = normalizeDetection(env);
    const tenant = await this.db.resolveTenantBySlug(finding.tenantSlug);
    if (tenant === null) throw new NotFoundException('tenant inconnu'); // pas de tenant résolu

    const idemKey = idempotencyKey ?? detectionIdempotencyKey(env);
    return this.db.withTenant(tenant.id, async (c) => {
      const claim = await c.query(
        `INSERT INTO ingest_receipt (tenant_id, idem_key) VALUES (app_tenant(), $1)
         ON CONFLICT (tenant_id, idem_key) DO NOTHING RETURNING idem_key`,
        [idemKey],
      );
      if (claim.rows.length === 0) {
        const prev = await c.query<ReceiptRow>(
          'SELECT kind, result_id FROM ingest_receipt WHERE idem_key = $1',
          [idemKey],
        );
        const row = prev.rows[0];
        return { accepted: true, kind: 'incident', id: row.result_id, replayed: true };
      }
      const id = await this.createIncident(c, tenant.id, finding);
      await c.query('UPDATE ingest_receipt SET kind = $2, result_id = $3 WHERE idem_key = $1', [
        idemKey,
        'incident',
        id,
      ]);
      return { accepted: true, kind: 'incident', id, replayed: false };
    });
  }

  private async createIncident(
    c: PoolClient,
    tenantId: string,
    finding: ReturnType<typeof normalizeDetection>,
  ): Promise<string> {
    // personal_data et high_risk dérivés de la technique/tactique : exfiltration /
    // destruction / altération -> probable violation RGPD (art. 33) ; perte irréversible
    // (rançongiciel, destruction) -> risque élevé pour les droits (art. 34). On remplace
    // un `false` systématique qui éteignait l'obligation réglementaire pour ces incidents.
    const personalData = finding.personalDataBreach;
    const highRisk = finding.highRiskToRights;
    const r = await c.query<{ id: string }>(
      `INSERT INTO incident (tenant_id, ref, severity, aware_at, ack_due, resolution_due, personal_data, high_risk, breach_nature)
       VALUES ($1, $2, $3, now(), now() + make_interval(mins => $4), now() + make_interval(mins => $5), $6, $7, $8)
       RETURNING id`,
      [
        tenantId,
        finding.ref,
        finding.severity,
        ackMinutesFor(finding.severity),
        resolutionMinutesFor(finding.severity),
        personalData,
        highRisk,
        finding.breachNature,
      ],
    );
    const id = r.rows[0].id;
    // Persistance d'attaque du tenant APRÈS insertion (ce constat inclus) : si cette détection
    // prolonge une chaîne au-delà du seuil de durée, la réponse « campagne persistante »
    // s'arme. Contrôle déterministe partagé avec le scorecard et la tuile analyste.
    const persistentChains = await this.tenantPersistentChains(c);
    // Largeur d'attaque du tenant APRÈS insertion : si ce constat porte une entité à >= 3
    // techniques distinctes, la réponse « campagne multi-techniques » s'arme. Même contrôle
    // déterministe (attack-breadth) que l'endpoint et la tuile analyste (source unique).
    const multiStageEntities = await this.tenantMultiStageEntities(c);
    await this.soar.persistOnClient(c, tenantId, {
      kind: 'incident',
      ref: finding.ref,
      incidentId: id,
      ctx: {
        kind: 'incident',
        severity: finding.severity,
        personalData,
        ruleGroups: finding.ruleGroups,
        agentId: null,
        persistentChains,
        multiStageEntities,
      },
    });
    return id;
  }

  /** Nombre d'entités sous campagne multi-techniques du tenant sur le client RLS courant.
   * Même contrôle déterministe (attack-breadth) que l'endpoint et la tuile analyste. */
  private async tenantMultiStageEntities(c: PoolClient): Promise<number> {
    const rows = (
      await c.query<{ ref: string; aware_at: Date | null }>(
        `SELECT ref, aware_at FROM incident WHERE ref LIKE 'SENTINEL-%'`,
      )
    ).rows;
    const detections: BreadthDetection[] = rows.map((row) => {
      const parsed = parseDetectionRef(row.ref);
      return { mitre: parsed.mitre, sourceIp: parsed.sourceIp, aware_at: row.aware_at === null ? null : row.aware_at.toISOString() };
    });
    return summarizeAttackBreadth(detections).count;
  }

  /** Nombre de chaînes d'attaque persistantes du tenant sur le client RLS courant. Même
   * contrôle déterministe que le scorecard et la tuile analyste (source unique). */
  private async tenantPersistentChains(c: PoolClient): Promise<number> {
    const rows = (
      await c.query<{ ref: string; aware_at: Date | null }>(
        `SELECT ref, aware_at FROM incident WHERE ref LIKE 'SENTINEL-%'`,
      )
    ).rows;
    const detections: PersistenceDetection[] = rows.map((row) => ({
      mitre: parseDetectionRef(row.ref).mitre,
      aware_at: row.aware_at === null ? null : row.aware_at.toISOString(),
    }));
    return summarizeAttackPersistence(detections, Date.now()).count;
  }
}
