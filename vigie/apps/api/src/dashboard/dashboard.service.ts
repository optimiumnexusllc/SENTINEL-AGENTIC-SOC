import { Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { DbService } from '../db/db.service';

export interface DashboardSummary {
  incidents: { total: number; by_severity: Record<string, number> };
  vulnerabilities: { total: number; by_band: Record<string, number> };
  playbooks: { runs: number; pending_approvals: number };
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
    return this.db.withTenantRead(tenant, async (c: PoolClient) => {
      const incBy = await c.query<CountRow>('SELECT severity AS key, count(*)::int AS n FROM incident GROUP BY severity');
      const vulnBy = await c.query<CountRow>('SELECT band AS key, count(*)::int AS n FROM vulnerability GROUP BY band');
      const runs = await c.query<{ n: number }>('SELECT count(*)::int AS n FROM playbook_run');
      const pending = await c.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM playbook_action WHERE decision = 'needs_approval' AND state = 'proposed'`,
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
      };
    });
  }
}
