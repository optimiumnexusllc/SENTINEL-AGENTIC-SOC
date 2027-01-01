import { Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { DbService } from '../db/db.service';
import { summarizeSla, type SlaRow } from '../vulnerabilities/sla';
import { summarizeIncidentSla, type IncidentSlaRow } from '../incidents/incident-sla';
import { buildTenantPosture, type TenantPosture } from './tenant-posture';
import {
  buildWorklist,
  type Worklist,
  type VulnWorkRow,
  type IncidentWorkRow,
} from './worklist';
import { summarizeLifecycle, type LifecycleRow } from '../incidents/incident-lifecycle';
import { summarizeRemediation, type RemediationRow } from '../vulnerabilities/remediation';
import { buildScorecard, type Scorecard, type ScorecardInput } from './scorecard';
import type { AdminSurface, NetworkPostureEvent } from '../network-posture/network-posture.service';

const REPORT_POSTURE_HISTORY_LIMIT = 10;
import { buildExecutiveReport, type ExecutiveReport } from './report';
import {
  buildDetectionsView,
  isDetectionRef,
  parseDetectionRef,
  type DetectionsView,
  type DetectionRow,
} from './detections';
import {
  summarizeAttackPersistence,
  type PersistenceDetection,
  type AttackPersistence,
} from './attack-persistence';
import { summarizeAttackBreadth, type BreadthDetection, type AttackBreadth } from './attack-breadth';
import { sealDigest } from './seal';
import { buildScoreTrend, type ScoreTrend } from './trend';
import { summarizeApprovalSla } from './approval-sla';

export interface DashboardSummary {
  incidents: { total: number; by_severity: Record<string, number> };
  vulnerabilities: { total: number; by_band: Record<string, number> };
  playbooks: { runs: number; pending_approvals: number };
  posture: TenantPosture;
}

interface SlaDueRow {
  id: string;
  cve: string | null;
  sla_due: Date | null;
  state: string;
  band: string | null;
  accepted_until: Date | null;
}

interface IncidentAckRow {
  id: string;
  ref: string;
  ack_due: Date | null;
  acknowledged_at: Date | null;
  status: string;
  severity: string | null;
}

interface CountRow {
  key: string;
  n: number;
}

export interface ReportSnapshotResult {
  period: string;
  created: boolean; // false = l'instantané existait déjà (idempotent)
  generated_at: string;
}

export interface ReportSnapshotMeta {
  period: string;
  generated_at: string;
  grade: string | null;
  score: number | null; // note 0-100 figée (pour la sparkline de tendance)
  digest: string; // sceau SHA-256 du rapport (inviolabilité)
}

export interface ReportSealVerification {
  period: string;
  generated_at: string;
  digest: string;
  intact: boolean; // false = le rapport archivé a été altéré depuis le scellement
}

interface DetectionDbRow {
  id: string;
  ref: string;
  severity: string | null;
  status: string;
  ack_due: Date | null;
  acknowledged_at: Date | null;
  aware_at: Date | null;
}

const SEVERITIES = ['S1', 'S2', 'S3', 'S4'];
const BANDS = ['P1', 'P2', 'P3', 'P4'];

function tally(rows: CountRow[], keys: string[]): Record<string, number> {
  const base = Object.fromEntries(keys.map((k) => [k, 0]));
  return rows.reduce((acc, r) => ({ ...acc, [r.key]: r.n }), base);
}

/**
 * Agrégats du tableau de bord, en LECTURE (réplicas). Quelques COUNT groupés,
 * tous tenant-scopés par la RLS — pas de fan-out ligne à ligne.
 */
@Injectable()
export class DashboardService {
  constructor(private readonly db: DbService) {}

  summary(tenant: string): Promise<DashboardSummary> {
    const nowMs = Date.now();
    return this.db.withTenantRead(tenant, async (c: PoolClient) => {
      const incBy = await c.query<CountRow>('SELECT severity AS key, count(*)::int AS n FROM incident GROUP BY severity');
      const vulnBy = await c.query<CountRow>('SELECT band AS key, count(*)::int AS n FROM vulnerability GROUP BY band');
      const runs = await c.query<{ n: number }>('SELECT count(*)::int AS n FROM playbook_run');
      const pending = await c.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM playbook_action WHERE decision = 'needs_approval' AND state = 'proposed'`,
      );
      // Posture tenant : dépassements de SLA de remédiation et d'acquittement,
      // calculés par les mêmes agrégateurs purs que les endpoints /sla dédiés.
      const vulnRows = (
        await c.query<SlaDueRow>('SELECT id, cve, sla_due, state, band, accepted_until FROM vulnerability')
      ).rows;
      const incRows = (
        await c.query<IncidentAckRow>('SELECT id, ref, ack_due, acknowledged_at, status, severity FROM incident')
      ).rows;
      const slaRows: SlaRow[] = vulnRows.map((r) => ({
        sla_due: r.sla_due === null ? null : r.sla_due.toISOString(),
        state: r.state,
        band: r.band,
        accepted_until: r.accepted_until === null ? null : r.accepted_until.toISOString(),
      }));
      const incSlaRows: IncidentSlaRow[] = incRows.map((r) => ({
        ack_due: r.ack_due === null ? null : r.ack_due.toISOString(),
        acknowledged_at: r.acknowledged_at === null ? null : r.acknowledged_at.toISOString(),
        status: r.status,
        severity: r.severity,
      }));
      const posture = buildTenantPosture(
        summarizeSla(slaRows, nowMs).overdue,
        summarizeIncidentSla(incSlaRows, nowMs).overdue,
      );

      const incSeverity = tally(incBy.rows, SEVERITIES);
      const vulnBand = tally(vulnBy.rows, BANDS);
      return {
        incidents: {
          total: Object.values(incSeverity).reduce((a, b) => a + b, 0),
          by_severity: incSeverity,
        },
        vulnerabilities: {
          total: Object.values(vulnBand).reduce((a, b) => a + b, 0),
          by_band: vulnBand,
        },
        playbooks: { runs: runs.rows[0].n, pending_approvals: pending.rows[0].n },
        posture,
      };
    });
  }

  /**
   * Worklist « à traiter » : les éléments réellement en dépassement pour le
   * tenant (vulnérabilités hors délai SLA, incidents non acquittés dans les
   * délais). Lecture RLS, tenant-scopée ; même logique de dépassement que la
   * posture et les endpoints /sla dédiés (réutilisation de buildWorklist).
   */
  worklist(tenant: string): Promise<Worklist> {
    const nowMs = Date.now();
    return this.db.withTenantRead(tenant, async (c: PoolClient) => {
      const vulnRows = (
        await c.query<SlaDueRow>('SELECT id, cve, sla_due, state, band, accepted_until FROM vulnerability')
      ).rows;
      const incRows = (
        await c.query<IncidentAckRow>('SELECT id, ref, ack_due, acknowledged_at, status, severity FROM incident')
      ).rows;
      const vulnWork: VulnWorkRow[] = vulnRows.map((r) => ({
        id: r.id,
        cve: r.cve,
        band: r.band,
        sla_due: r.sla_due === null ? null : r.sla_due.toISOString(),
        state: r.state,
        accepted_until: r.accepted_until === null ? null : r.accepted_until.toISOString(),
      }));
      const incWork: IncidentWorkRow[] = incRows.map((r) => ({
        id: r.id,
        ref: r.ref,
        severity: r.severity,
        ack_due: r.ack_due === null ? null : r.ack_due.toISOString(),
        acknowledged_at: r.acknowledged_at === null ? null : r.acknowledged_at.toISOString(),
        status: r.status,
      }));
      return buildWorklist(vulnWork, incWork, nowMs);
    });
  }

  /**
   * Vue « détections SENTINEL » : incidents d'origine corrélée (référence
   * `SENTINEL-…`), enrichis de leur technique ATT&CK et IP source. Lecture RLS ;
   * la projection est faite par buildDetectionsView (pur, déterministe). Filtre côté
   * SQL sur le préfixe pour ne ramener que les incidents concernés.
   */
  detections(tenant: string): Promise<DetectionsView> {
    const nowMs = Date.now();
    return this.db.withTenantRead(tenant, async (c: PoolClient) => {
      const rows = (
        await c.query<DetectionDbRow>(
          `SELECT id, ref, severity, status, ack_due, acknowledged_at, aware_at
             FROM incident WHERE ref LIKE 'SENTINEL-%' ORDER BY aware_at DESC`,
        )
      ).rows;
      const mapped: DetectionRow[] = rows.map((r) => ({
        id: r.id,
        ref: r.ref,
        severity: r.severity,
        status: r.status,
        ack_due: r.ack_due === null ? null : r.ack_due.toISOString(),
        acknowledged_at: r.acknowledged_at === null ? null : r.acknowledged_at.toISOString(),
        aware_at: r.aware_at === null ? null : r.aware_at.toISOString(),
      }));
      return buildDetectionsView(mapped, nowMs);
    });
  }

  /**
   * Chaînes d'attaque PERSISTANTES du tenant — vue analyste des campagnes soutenues
   * encore actives. Même source que la pénalité de scorecard (contrôle déterministe
   * summarizeAttackPersistence), exposée ici en détail (technique, durée, dernière vue)
   * pour que l'analyste priorise. Lecture RLS ; technique dérivée de la référence SENTINEL.
   */
  attackPersistence(tenant: string): Promise<AttackPersistence> {
    const nowMs = Date.now();
    return this.db.withTenantRead(tenant, (c: PoolClient) => this.persistenceOn(c, nowMs));
  }

  /**
   * LARGEUR d'attaque du tenant — campagnes MULTI-TECHNIQUES par entité (IP source).
   * Complément de la persistance (durée) : ici la largeur (techniques distinctes visant une
   * même cible). Même source SENTINEL (référence `SENTINEL-<technique>-<ip>`), lecture RLS.
   */
  attackBreadth(tenant: string): Promise<AttackBreadth> {
    return this.db.withTenantRead(tenant, async (c: PoolClient) => {
      const rows = (
        await c.query<{ ref: string; aware_at: Date | null }>(
          `SELECT ref, aware_at FROM incident WHERE ref LIKE 'SENTINEL-%'`,
        )
      ).rows;
      const detections: BreadthDetection[] = rows.map((r) => {
        const parsed = parseDetectionRef(r.ref);
        return { mitre: parsed.mitre, sourceIp: parsed.sourceIp, aware_at: r.aware_at === null ? null : r.aware_at.toISOString() };
      });
      return summarizeAttackBreadth(detections);
    });
  }

  /** Calcul des chaînes persistantes sur un client RLS donné (source unique, réutilisée par
   * l'endpoint analyste ET la ligne « Menace » du rapport — pas de double vérité). */
  private async persistenceOn(c: PoolClient, nowMs: number): Promise<AttackPersistence> {
    const rows = (
      await c.query<{ ref: string; aware_at: Date | null }>(
        `SELECT ref, aware_at FROM incident WHERE ref LIKE 'SENTINEL-%'`,
      )
    ).rows;
    const detections: PersistenceDetection[] = rows.map((r) => ({
      mitre: parseDetectionRef(r.ref).mitre,
      aware_at: r.aware_at === null ? null : r.aware_at.toISOString(),
    }));
    return summarizeAttackPersistence(detections, nowMs);
  }

  /**
   * Carte de score (scorecard) du tenant — note globale A→F unifiant la réponse
   * aux incidents (MTTA/MTTR, dépassements) et la remédiation des vulnérabilités
   * (MTTR, dépassements SLA, non-assignées). Une lecture RLS par table ; la note
   * est calculée par buildScorecard (déterministe).
   */
  /**
   * Tendance de la note : score courant (live) vs score du dernier instantané
   * mensuel scellé. Une seule lecture RLS ; `buildScoreTrend` (pur) décide la
   * direction. Sans instantané de référence, direction `none` (honnête).
   */
  scoreTrend(tenant: string): Promise<ScoreTrend> {
    const nowMs = Date.now();
    return this.db.withTenantRead(tenant, async (c: PoolClient) => {
      const input = await this.scorecardInput(c, nowMs);
      const current = buildScorecard(input, nowMs).score;
      const snap = await c.query<{ score: string | null; period: string }>(
        `SELECT report->>'score' AS score, period FROM report_snapshot ORDER BY period DESC LIMIT 1`,
      );
      const row = snap.rows[0];
      const previous = row === undefined || row.score === null ? null : Number(row.score);
      return buildScoreTrend(current, previous, row?.period ?? null);
    });
  }

  scorecard(tenant: string): Promise<Scorecard> {
    const nowMs = Date.now();
    return this.db.withTenantRead(tenant, async (c: PoolClient) => {
      const input = await this.scorecardInput(c, nowMs);
      return buildScorecard(input, nowMs);
    });
  }

  /**
   * Rapport exécutif du tenant — livrable archivable consolidant la carte de
   * score, les temps moyens (MTTA/MTTR), la posture et le détail SLA, avec une
   * synthèse narrative déterministe. Une lecture RLS par table (partagée avec le
   * scorecard) ; l'assemblage est pur (buildExecutiveReport).
   */
  report(tenant: string): Promise<ExecutiveReport> {
    const nowMs = Date.now();
    return this.db.withTenantRead(tenant, (c: PoolClient) => this.buildReportOn(c, tenant, nowMs));
  }

  /** Assemble le rapport exécutif à partir d'un client RLS donné (source unique). */
  private async buildReportOn(c: PoolClient, tenant: string, nowMs: number): Promise<ExecutiveReport> {
    const input = await this.scorecardInput(c, nowMs);
    const postureHistory = (
      await c.query<NetworkPostureEvent>(
        `SELECT admin_surface, admin_cidr, recorded_at FROM network_posture_history
           ORDER BY recorded_at DESC, id DESC LIMIT ${REPORT_POSTURE_HISTORY_LIMIT}`,
      )
    ).rows;
    const attackPersistence = await this.persistenceOn(c, nowMs);
    // Largeur d'attaque (campagnes multi-techniques par entité), pour la ligne « Menace (largeur) ».
    // Même source SENTINEL et même contrôle (summarizeAttackBreadth) que l'endpoint attack-breadth.
    const breadthRows = (
      await c.query<{ ref: string; aware_at: Date | null }>(`SELECT ref, aware_at FROM incident WHERE ref LIKE 'SENTINEL-%'`)
    ).rows;
    const attackBreadth = summarizeAttackBreadth(
      breadthRows.map((r) => {
        const parsed = parseDetectionRef(r.ref);
        return { mitre: parsed.mitre, sourceIp: parsed.sourceIp, aware_at: r.aware_at === null ? null : r.aware_at.toISOString() };
      }),
    );
    // File 4-eyes : risque + ancienneté des actions encore en attente (pour la ligne
    // « Gouvernance »). Même source que l'endpoint pending-approvals (scope RLS).
    const pendingApprovals = (
      await c.query<{ risk: string; createdAt: Date }>(
        `SELECT risk, created_at AS "createdAt" FROM playbook_action
           WHERE decision = 'needs_approval' AND state = 'proposed'`,
      )
    ).rows;
    return buildExecutiveReport(
      {
        tenant,
        scorecard: buildScorecard(input, nowMs),
        posture: buildTenantPosture(input.vulnSla.overdue, input.incidentSla.overdue),
        incidentSla: input.incidentSla,
        vulnSla: input.vulnSla,
        lifecycle: input.incidentLifecycle,
        remediation: input.remediation,
        networkAdminSurface: input.networkAdminSurface,
        postureHistory,
        attackPersistence,
        attackBreadth,
        pendingApprovals,
      },
      nowMs,
    );
  }

  /**
   * Gèle le rapport exécutif du tenant en instantané immuable pour `period`
   * (YYYY-MM). Idempotent : au plus un instantané par (tenant, période) — une
   * re-génération renvoie l'existant sans l'écraser (preuve de production stable).
   */
  async snapshotReport(tenant: string, period: string): Promise<ReportSnapshotResult> {
    const nowMs = Date.now();
    return this.db.withTenant(tenant, async (c: PoolClient) => {
      const report = await this.buildReportOn(c, tenant, nowMs);
      const ins = await c.query<{ generated_at: Date }>(
        `INSERT INTO report_snapshot (tenant_id, period, report, digest) VALUES (app_tenant(), $1, $2::jsonb, $3)
         ON CONFLICT (tenant_id, period) DO NOTHING RETURNING generated_at`,
        [period, JSON.stringify(report), sealDigest(report)],
      );
      if (ins.rows.length > 0) {
        return { period, created: true, generated_at: ins.rows[0].generated_at.toISOString() };
      }
      const prev = await c.query<{ generated_at: Date }>(
        'SELECT generated_at FROM report_snapshot WHERE period = $1',
        [period],
      );
      return { period, created: false, generated_at: prev.rows[0].generated_at.toISOString() };
    });
  }

  /** Liste les instantanés mensuels du tenant (métadonnées + sceau, plus récent d'abord). */
  listSnapshots(tenant: string): Promise<ReportSnapshotMeta[]> {
    return this.db.withTenantRead(tenant, async (c: PoolClient) => {
      const r = await c.query<{ period: string; generated_at: Date; grade: string | null; score: string | null; digest: string }>(
        `SELECT period, generated_at, report->>'grade' AS grade, report->>'score' AS score, digest
           FROM report_snapshot ORDER BY period DESC`,
      );
      return r.rows.map((x) => ({
        period: x.period,
        generated_at: x.generated_at.toISOString(),
        grade: x.grade,
        score: x.score === null ? null : Number(x.score),
        digest: x.digest,
      }));
    });
  }

  /**
   * Vérifie le sceau d'un instantané : recalcule le condensat canonique du rapport
   * STOCKÉ et le compare au condensat scellé à l'émission. `intact=false` signale une
   * altération en base (le rapport a été modifié après scellement). null si absent.
   */
  verifySnapshot(tenant: string, period: string): Promise<ReportSealVerification | null> {
    return this.db.withTenantRead(tenant, async (c: PoolClient) => {
      const r = await c.query<{ report: ExecutiveReport; digest: string; generated_at: Date }>(
        'SELECT report, digest, generated_at FROM report_snapshot WHERE period = $1',
        [period],
      );
      const row = r.rows[0];
      if (row === undefined) return null;
      const recomputed = sealDigest(row.report);
      return {
        period,
        generated_at: row.generated_at.toISOString(),
        digest: row.digest,
        intact: recomputed === row.digest,
      };
    });
  }

  /** Renvoie le rapport figé d'une période, ou null si aucun instantané. */
  getSnapshot(tenant: string, period: string): Promise<ExecutiveReport | null> {
    return this.db.withTenantRead(tenant, async (c: PoolClient) => {
      const r = await c.query<{ report: ExecutiveReport }>(
        'SELECT report FROM report_snapshot WHERE period = $1',
        [period],
      );
      return r.rows[0]?.report ?? null;
    });
  }

  /**
   * Génère l'instantané mensuel pour TOUS les tenants actifs (maintenance
   * plateforme, déclenchée par CronJob). Séquentiel, idempotent. Renvoie le nombre
   * d'instantanés créés et ignorés (déjà présents).
   */
  async snapshotAll(period: string): Promise<{ period: string; created: number; skipped: number }> {
    const tenants = (await this.db.listTenants()).filter((t) => t.status === 'active');
    return tenants.reduce<Promise<{ period: string; created: number; skipped: number }>>(
      async (accP, t) => {
        const acc = await accP;
        const res = await this.snapshotReport(t.id, period);
        return { period, created: acc.created + (res.created ? 1 : 0), skipped: acc.skipped + (res.created ? 0 : 1) };
      },
      Promise.resolve({ period, created: 0, skipped: 0 }),
    );
  }

  /**
   * État opérationnel du tenant (résumés + posture) pour les consommateurs
   * externes (ex. outbox de notifications). Une lecture RLS par table.
   */
  tenantState(tenant: string): Promise<{ input: ScorecardInput; posture: TenantPosture }> {
    const nowMs = Date.now();
    return this.db.withTenantRead(tenant, async (c: PoolClient) => {
      const input = await this.scorecardInput(c, nowMs);
      return { input, posture: buildTenantPosture(input.vulnSla.overdue, input.incidentSla.overdue) };
    });
  }

  /** Lecture RLS + résumés partagés par scorecard() et report() (une par table). */
  private async scorecardInput(c: PoolClient, nowMs: number): Promise<ScorecardInput> {
    const incRows = (
        await c.query<{
          ref: string;
          aware_at: Date | null;
          acknowledged_at: Date | null;
          ack_due: Date | null;
          resolution_due: Date | null;
          resolved_at: Date | null;
          status: string;
          severity: string | null;
          assigned_to: string | null;
        }>(
          'SELECT ref, aware_at, acknowledged_at, ack_due, resolution_due, resolved_at, status, severity, assigned_to FROM incident',
        )
      ).rows;
      const vulnRows = (
        await c.query<{
          created_at: Date | null;
          fixed_at: Date | null;
          sla_due: Date | null;
          state: string;
          band: string | null;
          accepted_until: Date | null;
          assigned_to: string | null;
        }>('SELECT created_at, fixed_at, sla_due, state, band, accepted_until, assigned_to FROM vulnerability')
      ).rows;
      const iso = (d: Date | null): string | null => (d === null ? null : d.toISOString());

      const lifecycleRows: LifecycleRow[] = incRows.map((r) => ({
        aware_at: iso(r.aware_at),
        acknowledged_at: iso(r.acknowledged_at),
        resolution_due: iso(r.resolution_due),
        resolved_at: iso(r.resolved_at),
        status: r.status,
        assigned_to: r.assigned_to,
      }));
      const incidentSlaRows: IncidentSlaRow[] = incRows.map((r) => ({
        ack_due: iso(r.ack_due),
        acknowledged_at: iso(r.acknowledged_at),
        status: r.status,
        severity: r.severity,
      }));
      const remediationRows: RemediationRow[] = vulnRows.map((r) => ({
        created_at: iso(r.created_at),
        fixed_at: iso(r.fixed_at),
        state: r.state,
        assigned_to: r.assigned_to,
      }));
      const vulnSlaRows: SlaRow[] = vulnRows.map((r) => ({
        sla_due: iso(r.sla_due),
        state: r.state,
        band: r.band,
        accepted_until: iso(r.accepted_until),
      }));

    // Posture réseau du tenant (surface d'administration) ; null si non remontée.
    const postureRows = (
      await c.query<{ admin_surface: AdminSurface }>(
        'SELECT admin_surface FROM network_posture LIMIT 1',
      )
    ).rows;

    // Chaînes d'attaque persistantes : dérivées des détections SENTINEL (technique extraite
    // de la référence, horodatage aware_at), par un contrôle déterministe sur la durée.
    const persistenceRows: PersistenceDetection[] = incRows
      .filter((r) => isDetectionRef(r.ref))
      .map((r) => ({ mitre: parseDetectionRef(r.ref).mitre, aware_at: iso(r.aware_at) }));
    const persistence = summarizeAttackPersistence(persistenceRows, nowMs);
    // Largeur d'attaque (campagnes multi-techniques par entité) : même source SENTINEL et même
    // contrôle (summarizeAttackBreadth) que l'endpoint, la tuile et la ligne « Menace (largeur) ».
    const breadth = summarizeAttackBreadth(
      incRows
        .filter((r) => isDetectionRef(r.ref))
        .map((r) => {
          const parsed = parseDetectionRef(r.ref);
          return { mitre: parsed.mitre, sourceIp: parsed.sourceIp, aware_at: iso(r.aware_at) };
        }),
    );

    // Gouvernance : actions SOAR à effet en attente d'approbation au-delà du seuil. Même
    // source (playbook_action) et même contrôle (summarizeApprovalSla) que la ligne
    // « Gouvernance » du rapport et la tuile analyste — une seule vérité.
    const approvalRows = (
      await c.query<{ risk: string; createdAt: Date }>(
        `SELECT risk, created_at AS "createdAt" FROM playbook_action
           WHERE decision = 'needs_approval' AND state = 'proposed'`,
      )
    ).rows;
    const approvalSla = summarizeApprovalSla(approvalRows, nowMs);

    return {
      incidentLifecycle: summarizeLifecycle(lifecycleRows, nowMs),
      incidentSla: summarizeIncidentSla(incidentSlaRows, nowMs),
      remediation: summarizeRemediation(remediationRows, nowMs),
      vulnSla: summarizeSla(vulnSlaRows, nowMs),
      networkAdminSurface: postureRows[0]?.admin_surface ?? null,
      persistentChains: persistence.count,
      multiStageCampaigns: breadth.count,
      approvalsOverdue: approvalSla.breaching,
    };
  }
}
