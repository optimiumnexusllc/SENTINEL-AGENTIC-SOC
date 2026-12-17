import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { setupOidc, type OidcHarness } from './helpers/oidc-test';

const TENANT_A = '11111111-1111-1111-1111-111111111111';
const TENANT_B = '22222222-2222-2222-2222-222222222222';
const CVE_A = 'CVE-2024-1111';
const CVE_B = 'CVE-2024-2222';
const CVSS_A = 9;
const CVSS_B = 8;

function vulnAlert(agentId: string, cve: string, cvss: number): object {
  return { agent: { id: agentId }, data: { vulnerability: { cve, cvss3_score: cvss } } };
}

describe('Ingestion Wazuh (alerte -> tenant via agent -> vuln priorisée)', () => {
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
    await admin.query(
      `INSERT INTO tenant(id, slug, name) VALUES ($1,'tenant-a','A'), ($2,'tenant-b','B')`,
      [TENANT_A, TENANT_B],
    );
    await admin.query(
      `INSERT INTO agent(agent_id, tenant_id) VALUES ('agent-a',$1), ('agent-b',$2)`,
      [TENANT_A, TENANT_B],
    );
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

  const ingestToken = (): Promise<string> => oidc.sign({ sub: 'gateway', tenant: TENANT_A, roles: ['ingest'] });
  const analyst = (tenant: string): Promise<string> => oidc.sign({ sub: `u-${tenant}`, tenant, roles: ['analyst'] });

  it('ingère une alerte et crée une vulnérabilité priorisée dans le bon tenant', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/ingest/wazuh')
      .set('Authorization', `Bearer ${await ingestToken()}`)
      .send(vulnAlert('agent-a', CVE_A, CVSS_A));
    expect(res.status).toBe(HttpStatus.CREATED);
    expect(res.body.kind).toBe('vulnerability');
    expect(res.body.band).toBeDefined();

    await request(app.getHttpServer())
      .post('/v1/ingest/wazuh')
      .set('Authorization', `Bearer ${await ingestToken()}`)
      .send(vulnAlert('agent-b', CVE_B, CVSS_B))
      .expect(HttpStatus.CREATED);
  });

  it('isole les vulnérabilités par tenant', async () => {
    const a = await request(app.getHttpServer())
      .get('/v1/vulnerabilities')
      .set('Authorization', `Bearer ${await analyst(TENANT_A)}`);
    const cvesA = a.body.map((v: { cve: string }) => v.cve);
    expect(cvesA).toContain(CVE_A);
    expect(cvesA).not.toContain(CVE_B); // A ne voit pas la vuln de B

    const b = await request(app.getHttpServer())
      .get('/v1/vulnerabilities')
      .set('Authorization', `Bearer ${await analyst(TENANT_B)}`);
    const cvesB = b.body.map((v: { cve: string }) => v.cve);
    expect(cvesB).toContain(CVE_B);
    expect(cvesB).not.toContain(CVE_A);
  });

  it('refuse l’ingestion sans le rôle ingest (403)', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/ingest/wazuh')
      .set('Authorization', `Bearer ${await analyst(TENANT_A)}`)
      .send(vulnAlert('agent-a', 'CVE-2024-9999', CVSS_A));
    expect(res.status).toBe(HttpStatus.FORBIDDEN);
    expect(res.headers['content-type']).toContain('application/problem+json');
  });

  it('refuse un agent inconnu (404)', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/ingest/wazuh')
      .set('Authorization', `Bearer ${await ingestToken()}`)
      .send(vulnAlert('agent-inconnu', CVE_A, CVSS_A));
    expect(res.status).toBe(HttpStatus.NOT_FOUND);
  });
});
