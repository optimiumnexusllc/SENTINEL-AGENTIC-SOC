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
}
