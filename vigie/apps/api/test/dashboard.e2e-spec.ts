import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { setupOidc, type OidcHarness } from './helpers/oidc-test';

const TENANT_A = 'd1d1d1d1-dddd-4ddd-8ddd-dddddddddddd';
const TENANT_B = 'd2d2d2d2-dddd-4ddd-8ddd-dddddddddddd';
const LEVEL_S1 = 12;
const LEVEL_VULN = 10;
const CVSS = 9.1;

describe('Tableau de bord — agrégats tenant-scopés', () => {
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
    await admin.query(`INSERT INTO tenant(id, slug, name) VALUES ($1,'dash-a','A'), ($2,'dash-b','B')`, [TENANT_A, TENANT_B]);
    await admin.query(`INSERT INTO agent(agent_id, tenant_id) VALUES ('dash-a',$1)`, [TENANT_A]);
    await admin.end();

    process.env.PGUSER = 'vigie_app';
    process.env.PGPASSWORD = 'vigie';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.init();

    const ingest = `Bearer ${await oidc.sign({ sub: 'i', tenant: TENANT_A, roles: ['ingest'] })}`;
    await request(app.getHttpServer()).post('/v1/ingest/wazuh').set('Authorization', ingest)
      .send({ agent: { id: 'dash-a' }, rule: { id: '1', level: LEVEL_S1, description: 'ransomware', groups: ['ransomware'] } });
    await request(app.getHttpServer()).post('/v1/ingest/wazuh').set('Authorization', ingest)
      .send({ agent: { id: 'dash-a' }, rule: { id: '2', level: LEVEL_VULN, description: 'cve', groups: ['vulnerability-detector'] }, data: { vulnerability: { cve: 'CVE-2026-1', cvss3_score: CVSS } } });
  });

  afterAll(async () => {
    await app?.close();
  });

  it('agrège incidents, vulnérabilités et playbooks du tenant', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/dashboard/summary')
      .set('Authorization', `Bearer ${await oidc.sign({ sub: 'a', tenant: TENANT_A, roles: ['analyst'] })}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.incidents.total).toBeGreaterThanOrEqual(1);
    expect(res.body.incidents.by_severity.S1).toBeGreaterThanOrEqual(1);
    expect(res.body.vulnerabilities.total).toBeGreaterThanOrEqual(1);
    expect(res.body.playbooks.runs).toBeGreaterThanOrEqual(1);
    // L'incident rançongiciel crée une action à approuver (isolate_host).
    expect(res.body.playbooks.pending_approvals).toBeGreaterThanOrEqual(1);
  });

  it('isole les agrégats : le tenant B ne voit rien', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/dashboard/summary')
      .set('Authorization', `Bearer ${await oidc.sign({ sub: 'b', tenant: TENANT_B, roles: ['analyst'] })}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.incidents.total).toBe(0);
    expect(res.body.vulnerabilities.total).toBe(0);
    expect(res.body.playbooks.runs).toBe(0);
    expect(res.body.playbooks.pending_approvals).toBe(0);
  });
});
