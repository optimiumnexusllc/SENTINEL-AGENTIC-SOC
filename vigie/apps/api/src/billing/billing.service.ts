import { BadRequestException, Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { DbService } from '../db/db.service';

export interface BillingPlan {
  currency: string;
  base_cents: number;
  incident_rate_cents: number;
  agent_rate_cents: number;
  vuln_rate_cents: number;
  updated_at: string;
}

export type PlanInput = Omit<BillingPlan, 'updated_at'>;

export interface UsageLineItem {
  metric: string;
  quantity: number;
  unit_cents: number;
  amount_cents: number;
}

export interface UsageStatement {
  period: string;
  window: { start: string; end: string };
  quantities: { incidents: number; agents: number; vulnerabilities: number };
  priced: boolean;
  currency?: string;
  line_items?: UsageLineItem[];
  total_cents?: number;
  note?: string;
}

// Période de facturation 'YYYY-MM'. Accepte '2026-12' ; rejette '2026-13'
// (mois 13), '2026/12' (séparateur), '26-12' (année sur 2 chiffres).
// https://regex101.com/?regex=%5E%5Cd%7B4%7D-(0%5B1-9%5D%7C1%5B0-2%5D)%24
const PERIOD_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

// Fenêtre [1er du mois, 1er du mois suivant), calculée PAR POSTGRES pour éviter
// les pièges de dates côté JS (fuseaux, fin de mois).
const PERIOD_WINDOW = `WHERE created_at >= $1::timestamptz AND created_at < ($1::timestamptz + interval '1 month')`;

/**
 * Facturation à l'usage. Les quantités sont des COUNT déterministes sur la
 * fenêtre du mois, tenant-scopés (RLS). Les montants sont en centimes entiers,
 * calculés par le code à partir de la grille tarifaire stockée — jamais estimés.
 */
@Injectable()
export class BillingService {
  constructor(private readonly db: DbService) {}

  // Posée par la plateforme pour un tenant NOMMÉ (id en chemin). S'exécute sous
  // le contexte RLS de ce tenant : tenant_id = app_tenant() (WITH CHECK).
  setPlan(tenantId: string, plan: PlanInput): Promise<BillingPlan> {
    return this.db.withTenant(tenantId, async (c: PoolClient) =>
      (
        await c.query<BillingPlan>(
          `INSERT INTO billing_plan
             (tenant_id, currency, base_cents, incident_rate_cents, agent_rate_cents, vuln_rate_cents)
           VALUES (app_tenant(), $1, $2, $3, $4, $5)
           ON CONFLICT (tenant_id) DO UPDATE SET
             currency = EXCLUDED.currency,
             base_cents = EXCLUDED.base_cents,
             incident_rate_cents = EXCLUDED.incident_rate_cents,
             agent_rate_cents = EXCLUDED.agent_rate_cents,
             vuln_rate_cents = EXCLUDED.vuln_rate_cents,
             updated_at = now()
           RETURNING currency, base_cents, incident_rate_cents, agent_rate_cents, vuln_rate_cents, updated_at`,
          [plan.currency, plan.base_cents, plan.incident_rate_cents, plan.agent_rate_cents, plan.vuln_rate_cents],
        )
      ).rows[0],
    );
  }

  getPlan(tenant: string): Promise<BillingPlan | null> {
    return this.db.withTenantRead(tenant, async (c: PoolClient) => {
      const r = await c.query<BillingPlan>(
        `SELECT currency, base_cents, incident_rate_cents, agent_rate_cents, vuln_rate_cents, updated_at FROM billing_plan`,
      );
      return r.rows[0] ?? null;
    });
  }

  usage(tenant: string, period: string): Promise<UsageStatement> {
    if (!PERIOD_RE.test(period)) throw new BadRequestException("'period' au format YYYY-MM requis");
    const start = `${period}-01`;
    return this.db.withTenantRead(tenant, async (c: PoolClient) => {
      const win = await c.query<{ start: string; end: string }>(
        `SELECT $1::timestamptz AS start, ($1::timestamptz + interval '1 month') AS end`,
        [start],
      );
      const inc = await c.query<{ n: number }>(`SELECT count(*)::int AS n FROM incident ${PERIOD_WINDOW}`, [start]);
      const vuln = await c.query<{ n: number }>(`SELECT count(*)::int AS n FROM vulnerability ${PERIOD_WINDOW}`, [start]);
      // agent est HORS RLS (table de résolution de tenant) : filtre tenant
      // EXPLICITE via app_tenant(), sinon fuite inter-tenant.
      const agents = await c.query<{ n: number }>(
        `SELECT count(*)::int AS n FROM agent WHERE tenant_id = app_tenant() AND enrolled_at < ($1::timestamptz + interval '1 month')`,
        [start],
      );
      const plan = await c.query<BillingPlan>(
        `SELECT currency, base_cents, incident_rate_cents, agent_rate_cents, vuln_rate_cents, updated_at FROM billing_plan`,
      );
      const quantities = { incidents: inc.rows[0].n, agents: agents.rows[0].n, vulnerabilities: vuln.rows[0].n };
      const window = { start: win.rows[0].start, end: win.rows[0].end };
      const p = plan.rows[0];
      if (!p) {
        return {
          period,
          window,
          quantities,
          priced: false,
          note: 'Aucune grille tarifaire : la plateforme doit poser un plan (PUT /v1/billing/plans/{tenant}).',
        };
      }
      const lineItems: UsageLineItem[] = [
        { metric: 'base', quantity: 1, unit_cents: p.base_cents, amount_cents: p.base_cents },
        {
          metric: 'incidents',
          quantity: quantities.incidents,
          unit_cents: p.incident_rate_cents,
          amount_cents: quantities.incidents * p.incident_rate_cents,
        },
        {
          metric: 'agents',
          quantity: quantities.agents,
          unit_cents: p.agent_rate_cents,
          amount_cents: quantities.agents * p.agent_rate_cents,
        },
        {
          metric: 'vulnerabilities',
          quantity: quantities.vulnerabilities,
          unit_cents: p.vuln_rate_cents,
          amount_cents: quantities.vulnerabilities * p.vuln_rate_cents,
        },
      ];
      const total = lineItems.reduce((acc, li) => acc + li.amount_cents, 0);
      return { period, window, quantities, priced: true, currency: p.currency, line_items: lineItems, total_cents: total };
    });
  }
}
