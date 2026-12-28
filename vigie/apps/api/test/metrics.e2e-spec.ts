import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { setupOidc, type OidcHarness } from './helpers/oidc-test';

const TENANT = 'f1f1f1f1-ffff-4fff-8fff-ffffffffffff';

describe('Endpoint Prometheus /metrics (posture d’archivage du parc)', () => {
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
    await admin.query(`INSERT INTO tenant(id, slug, name) VALUES ($1,'metrics-a','A')`, [TENANT]);
    await admin.query(`INSERT INTO tenant_profile(tenant_id, is_manufacturer) VALUES ($1, true)`, [TENANT]);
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

  it('expose la posture au format Prometheus, SANS authentification, hors /v1', async () => {
    // Un tenant provisionné, aucune émission encore : unarchived=0, never_issued=1.
    const before = await srv().get('/metrics');
    expect(before.status).toBe(HttpStatus.OK);
    expect(before.headers['content-type']).toContain('text/plain');
    expect(before.text).toContain('vigie_parc_tenants 1');
    expect(before.text).toContain('vigie_parc_reports_never_issued 1');
    expect(before.text).toContain('vigie_parc_reports_unarchived 0');
  });

  it('reflète une émission non archivée (signal d’alerte unarchived=1)', async () => {
    const token = await oidc.sign({ sub: 'u', tenant: TENANT, roles: ['admin'] });
    const issue = await srv().post('/v1/compliance/issue').set('Authorization', `Bearer ${token}`);
    expect(issue.status).toBe(HttpStatus.CREATED);

    const after = await srv().get('/metrics');
    expect(after.status).toBe(HttpStatus.OK);
    expect(after.text).toContain('vigie_parc_reports_unarchived 1'); // émis mais pas archivé
    expect(after.text).toContain('vigie_report_issuance_total 1');
    // Horodatage renseigné (non nul) après émission.
    expect(after.text).not.toContain('vigie_report_issuance_last_timestamp_seconds 0');
  });

  it('expose la posture de fraîcheur CTI (total + périmés) au format Prometheus', async () => {
    const admin = new Pool({
      host: process.env.PGHOST,
      port: Number(process.env.PGPORT) || undefined,
      database: process.env.PGDATABASE,
      user: process.env.PGADMINUSER || 'postgres',
      password: process.env.PGADMINPASSWORD,
    });
    await admin.query('DELETE FROM cti_signal');
    // Un signal frais et un signal antédaté de 30 j (> seuil de 7 j).
    await admin.query(`INSERT INTO cti_signal (cve, kev) VALUES ('CVE-2026-FRESH', true)`);
    await admin.query(`INSERT INTO cti_signal (cve, kev) VALUES ('CVE-2025-OLD', true)`);
    await admin.query(`UPDATE cti_signal SET updated_at = now() - interval '30 days' WHERE cve = 'CVE-2025-OLD'`);
    await admin.end();

    const res = await srv().get('/metrics');
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.text).toContain('# TYPE vigie_cti_signals_stale gauge');
    expect(res.text).toContain('vigie_cti_signals_total 2');
    expect(res.text).toContain('vigie_cti_signals_stale 1');
  });

  it('expose la posture SLA du parc (ouvertes + dépassements) au format Prometheus', async () => {
    const admin = new Pool({
      host: process.env.PGHOST,
      port: Number(process.env.PGPORT) || undefined,
      database: process.env.PGDATABASE,
      user: process.env.PGADMINUSER || 'postgres',
      password: process.env.PGADMINPASSWORD,
    });
    await admin.query('DELETE FROM vulnerability');
    // Une ouverte en dépassement, une ouverte dans les temps, une résolue (hors SLA).
    await admin.query(`INSERT INTO vulnerability(tenant_id, state, band, sla_due) VALUES ($1,'open','P1', now() - interval '2 days')`, [TENANT]);
    await admin.query(`INSERT INTO vulnerability(tenant_id, state, band, sla_due) VALUES ($1,'open','P3', now() + interval '30 days')`, [TENANT]);
    await admin.query(`INSERT INTO vulnerability(tenant_id, state, band, sla_due) VALUES ($1,'resolved','P1', now() - interval '5 days')`, [TENANT]);
    await admin.end();

    const res = await srv().get('/metrics');
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.text).toContain('# TYPE vigie_vulnerabilities_overdue gauge');
    expect(res.text).toContain('vigie_vulnerabilities_open 2'); // la résolue est exclue
    expect(res.text).toContain('vigie_vulnerabilities_overdue 1');
  });

  it('expose la posture SLA d’acquittement des incidents (parc) au format Prometheus', async () => {
    const admin = new Pool({
      host: process.env.PGHOST,
      port: Number(process.env.PGPORT) || undefined,
      database: process.env.PGDATABASE,
      user: process.env.PGADMINUSER || 'postgres',
      password: process.env.PGADMINPASSWORD,
    });
    await admin.query('DELETE FROM incident');
    // Un incident en attente et en dépassement, un acquitté (exclu).
    await admin.query(`INSERT INTO incident(tenant_id, ref, severity, status, ack_due) VALUES ($1,'INC-M1','S1','open', now() - interval '1 hour')`, [TENANT]);
    await admin.query(`INSERT INTO incident(tenant_id, ref, severity, status, ack_due, acknowledged_at) VALUES ($1,'INC-M2','S2','open', now() - interval '1 hour', now())`, [TENANT]);
    await admin.end();

    const res = await srv().get('/metrics');
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.text).toContain('# TYPE vigie_incidents_ack_overdue gauge');
    expect(res.text).toContain('vigie_incidents_open 1'); // l'acquitté est exclu
    expect(res.text).toContain('vigie_incidents_ack_overdue 1');
  });

  it('expose la santé de livraison webhook (parc) au format Prometheus', async () => {
    const admin = new Pool({
      host: process.env.PGHOST,
      port: Number(process.env.PGPORT) || undefined,
      database: process.env.PGDATABASE,
      user: process.env.PGADMINUSER || 'postgres',
      password: process.env.PGADMINPASSWORD,
    });
    await admin.query('DELETE FROM webhook_delivery');
    await admin.query('DELETE FROM notification');
    // Deux tentatives tracées : une réussie, une échouée.
    await admin.query(`INSERT INTO webhook_delivery(tenant_id, ok, http_status, count, duration_ms) VALUES ($1, true, 204, 1, 10)`, [TENANT]);
    await admin.query(`INSERT INTO webhook_delivery(tenant_id, ok, http_status, error, count, duration_ms) VALUES ($1, false, 500, 'HTTP 500', 1, 20)`, [TENANT]);
    // Une notification en attente de ré-essai (backoff en cours), une livrée (exclue).
    await admin.query(`INSERT INTO notification(tenant_id, kind, severity, subject, next_attempt_at) VALUES ($1,'m1','high','A', now() + interval '1 hour')`, [TENANT]);
    await admin.query(`INSERT INTO notification(tenant_id, kind, severity, subject, delivered_at) VALUES ($1,'m2','high','B', now())`, [TENANT]);
    await admin.query(`UPDATE tenant_profile SET webhook_url='https://hooks.example.com/x', webhook_secret='xxxxxxxxxxxxxxxx' WHERE tenant_id=$1`, [TENANT]);
    await admin.end();

    const res = await srv().get('/metrics');
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.text).toContain('# TYPE vigie_webhook_pending_backoff gauge');
    expect(res.text).toContain('vigie_webhook_deliveries_total 2');
    expect(res.text).toContain('vigie_webhook_delivery_failures_total 1');
    expect(res.text).toContain('vigie_webhook_pending_backoff 1'); // la livrée est exclue
    expect(res.text).toContain('vigie_webhook_configured_tenants 1');
  });
});
