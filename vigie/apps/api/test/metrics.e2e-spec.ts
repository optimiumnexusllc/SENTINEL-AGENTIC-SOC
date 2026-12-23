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
});
