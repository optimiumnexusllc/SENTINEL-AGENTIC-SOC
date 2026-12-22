import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { setupOidc, type OidcHarness } from './helpers/oidc-test';

const TENANT_A = 'b1b1b1b1-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const TENANT_B = 'b2b2b2b2-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const PERIOD = '2026-06';

// Grille A (centimes). Attendu juin : 2 incidents, 3 vulns, 2 agents.
const BASE_CENTS = 10000;
const INCIDENT_RATE = 500;
const AGENT_RATE = 200;
const VULN_RATE = 50;
const PLAN_A = {
  currency: 'EUR',
  base_cents: BASE_CENTS,
  incident_rate_cents: INCIDENT_RATE,
  agent_rate_cents: AGENT_RATE,
  vuln_rate_cents: VULN_RATE,
};
const EXPECT_INCIDENTS = 2;
const EXPECT_VULNS = 3;
const EXPECT_AGENTS = 2;
const EXPECT_TOTAL = BASE_CENTS + EXPECT_INCIDENTS * INCIDENT_RATE + EXPECT_VULNS * VULN_RATE + EXPECT_AGENTS * AGENT_RATE;

describe('Facturation à l’usage (tenant-scopée, montants déterministes)', () => {
  let app: INestApplication;
  let oidc: OidcHarness;

  beforeAll(async () => {
    oidc = await setupOidc();
    const admin = new Pool({
      host: process.env.PGHOST,
      port: Number(process.env.PGPORT) || undefined,
      database: process.env.PGDATABASE,
      user: process.env.PGADMINUSER || 'postgres',
      password: process.env.PGADMINPASSWORD,
    });
    await admin.query(`ALTER ROLE vigie_app WITH LOGIN PASSWORD 'vigie'`);
    await admin.query('TRUNCATE tenant RESTART IDENTITY CASCADE');
    await admin.query(`INSERT INTO tenant(id, slug, name) VALUES ($1,'bil-a','A'), ($2,'bil-b','B')`, [TENANT_A, TENANT_B]);

    // A — 2 incidents en juin, 1 hors période (mai).
    await admin.query(
      `INSERT INTO incident(tenant_id, ref, severity, created_at) VALUES
         ($1,'A-1','S2','2026-06-05T10:00:00Z'),
         ($1,'A-2','S3','2026-06-20T10:00:00Z'),
         ($1,'A-3','S4','2026-05-15T10:00:00Z')`,
      [TENANT_A],
    );
    // A — 3 vulnérabilités en juin, 1 hors période (juillet).
    await admin.query(
      `INSERT INTO vulnerability(tenant_id, created_at) VALUES
         ($1,'2026-06-02T10:00:00Z'), ($1,'2026-06-10T10:00:00Z'),
         ($1,'2026-06-28T10:00:00Z'), ($1,'2026-07-01T10:00:00Z')`,
      [TENANT_A],
    );
    // A — 2 agents enrôlés avant fin juin, 1 après (juillet, exclu).
    await admin.query(
      `INSERT INTO agent(agent_id, tenant_id, enrolled_at) VALUES
         ('bil-a1',$1,'2026-05-01T10:00:00Z'), ('bil-a2',$1,'2026-06-10T10:00:00Z'),
         ('bil-a3',$1,'2026-07-05T10:00:00Z')`,
      [TENANT_A],
    );
    // B — 1 incident en juin, aucun plan posé.
    await admin.query(`INSERT INTO incident(tenant_id, ref, severity, created_at) VALUES ($1,'B-1','S1','2026-06-09T10:00:00Z')`, [TENANT_B]);
    await admin.end();

    process.env.PGUSER = 'vigie_app';
    process.env.PGPASSWORD = 'vigie';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  const srv = (): ReturnType<typeof request> => request(app.getHttpServer());
  const bearer = async (tenant: string, roles: string[]): Promise<string> => `Bearer ${await oidc.sign({ sub: `u-${tenant}`, tenant, roles })}`;
  const platform = (): Promise<string> => bearer(TENANT_A, ['platform']);

  it('la plateforme pose la grille d’un tenant nommé (id en chemin)', async () => {
    const res = await srv().put(`/v1/billing/plans/${TENANT_A}`).set('Authorization', await platform()).send(PLAN_A);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.base_cents).toBe(PLAN_A.base_cents);
    expect(res.body.currency).toBe('EUR');
  });

  it('calcule un relevé déterministe sur la fenêtre du mois (admin du tenant)', async () => {
    const res = await srv().get(`/v1/billing/usage?period=${PERIOD}`).set('Authorization', await bearer(TENANT_A, ['admin']));
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.priced).toBe(true);
    expect(res.body.quantities).toEqual({ incidents: EXPECT_INCIDENTS, agents: EXPECT_AGENTS, vulnerabilities: EXPECT_VULNS });
    expect(res.body.total_cents).toBe(EXPECT_TOTAL);
    const base = res.body.line_items.find((li: { metric: string }) => li.metric === 'base');
    expect(base.amount_cents).toBe(PLAN_A.base_cents);
  });

  it('isole : le tenant B ne voit ni la grille ni l’usage de A', async () => {
    const res = await srv().get(`/v1/billing/usage?period=${PERIOD}`).set('Authorization', await bearer(TENANT_B, ['admin']));
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.priced).toBe(false); // aucune grille pour B => pas de montant inventé
    expect(res.body.quantities.incidents).toBe(1);
    expect(res.body.note).toContain('grille');
    const plan = await srv().get('/v1/billing/plan').set('Authorization', await bearer(TENANT_B, ['admin']));
    expect(plan.status).toBe(HttpStatus.NOT_FOUND);
  });

  it('valide la période et exige le paramètre', async () => {
    const bad = await srv().get('/v1/billing/usage?period=2026-13').set('Authorization', await bearer(TENANT_A, ['admin']));
    expect(bad.status).toBe(HttpStatus.BAD_REQUEST);
    const missing = await srv().get('/v1/billing/usage').set('Authorization', await bearer(TENANT_A, ['admin']));
    expect(missing.status).toBe(HttpStatus.BAD_REQUEST);
  });

  it('garde les rôles : lecture réservée admin/plateforme, pose réservée plateforme', async () => {
    const analyst = await srv().get(`/v1/billing/usage?period=${PERIOD}`).set('Authorization', await bearer(TENANT_A, ['analyst']));
    expect(analyst.status).toBe(HttpStatus.FORBIDDEN);
    const notPlatform = await srv().put(`/v1/billing/plans/${TENANT_A}`).set('Authorization', await bearer(TENANT_A, ['admin'])).send(PLAN_A);
    expect(notPlatform.status).toBe(HttpStatus.FORBIDDEN);
    const badId = await srv().put('/v1/billing/plans/not-a-uuid').set('Authorization', await platform()).send(PLAN_A);
    expect(badId.status).toBe(HttpStatus.BAD_REQUEST);
  });
});
