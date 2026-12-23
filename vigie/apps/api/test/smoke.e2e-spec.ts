import { ChildProcess, spawn } from 'node:child_process';
import { AddressInfo, createServer } from 'node:net';
import { join } from 'node:path';
import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { setupOidc, type OidcHarness } from './helpers/oidc-test';

const PLATFORM_TENANT = 'f1f1f1f1-ffff-4fff-8fff-ffffffffffff';
const LEVEL_CRITICAL = 12; // -> incident sévère
const HEALTH_MAX_ATTEMPTS = 50;
const HEALTH_POLL_MS = 100;
const PDF_MAGIC = '%PDF-';

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const s = createServer();
    s.once('error', reject);
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address() as AddressInfo;
      s.close(() => resolve(port));
    });
  });
}

async function waitHealthy(url: string, attempt = 0): Promise<void> {
  try {
    const r = await fetch(`${url}/healthz`);
    if (r.status === HttpStatus.OK) return;
  } catch {
    // pas encore prêt
  }
  if (attempt >= HEALTH_MAX_ATTEMPTS) throw new Error('regtimer non démarré');
  await new Promise((r) => setTimeout(r, HEALTH_POLL_MS));
  return waitHealthy(url, attempt + 1);
}

/**
 * Test de fumée de bout en bout : un parcours unique à travers l'API réelle
 * (PostgreSQL + RLS + regtimer) — provisionner un tenant, ingérer une alerte,
 * puis vérifier priorisation, dossier réglementaire, échéances, matrice, parc et
 * relevé PDF. Garde-fou d'intégration : si la chaîne casse quelque part, il rompt.
 */
describe('Smoke E2E — parcours complet détection → conformité', () => {
  let app: INestApplication;
  let oidc: OidcHarness;
  let regtimer: ChildProcess;
  let adminPool: Pool;
  let tenantId = '';
  let incidentId = '';

  beforeAll(async () => {
    const port = await freePort();
    regtimer = spawn('python3', ['-I', join(__dirname, '..', '..', 'regtimer', 'server.py')], {
      env: { ...process.env, REGTIMER_HOST: '127.0.0.1', REGTIMER_PORT: String(port) },
      stdio: 'ignore',
    });
    const regtimerUrl = `http://127.0.0.1:${port}`;
    process.env.REGTIMER_URL = regtimerUrl;
    await waitHealthy(regtimerUrl);

    oidc = await setupOidc();
    adminPool = new Pool({
      host: process.env.PGHOST,
      port: Number(process.env.PGPORT) || undefined,
      database: process.env.PGDATABASE,
      user: process.env.PGADMINUSER || 'postgres',
      password: process.env.PGADMINPASSWORD,
    });
    await adminPool.query(`ALTER ROLE vigie_app WITH LOGIN PASSWORD 'vigie'`);
    await adminPool.query('TRUNCATE tenant RESTART IDENTITY CASCADE');

    process.env.PGUSER = 'vigie_app';
    process.env.PGPASSWORD = 'vigie';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    await adminPool?.end();
    regtimer?.kill('SIGTERM');
  });

  const srv = (): ReturnType<typeof request> => request(app.getHttpServer());
  const token = (tenant: string, roles: string[]): Promise<string> => oidc.sign({ sub: `u-${tenant}`, tenant, roles });

  it('1. provisionne un tenant déclaré (fabricant + entité essentielle)', async () => {
    const res = await srv()
      .post('/v1/tenants')
      .set('Authorization', `Bearer ${await token(PLATFORM_TENANT, ['platform'])}`)
      .send({ slug: 'smoke-a', name: 'Smoke A', profile: { is_manufacturer: true, is_essential_entity: true } });
    expect(res.status).toBe(HttpStatus.CREATED);
    tenantId = res.body.id;
    // Enrôle un agent pour ce tenant (étape opérationnelle).
    await adminPool.query(`INSERT INTO agent(agent_id, tenant_id) VALUES ('smoke-agent', $1)`, [tenantId]);
  });

  it('2. ingère une alerte Wazuh et la priorise en incident', async () => {
    const res = await srv()
      .post('/v1/ingest/wazuh')
      .set('Authorization', `Bearer ${await token(tenantId, ['ingest'])}`)
      .set('Idempotency-Key', 'smoke-evt-1')
      .send({ agent: { id: 'smoke-agent' }, rule: { id: '5710', level: LEVEL_CRITICAL, description: 'exfiltration', groups: ['gdpr', 'authentication_failures'] } });
    expect(res.status).toBe(HttpStatus.CREATED);
    expect(res.body.kind).toBe('incident');
    incidentId = res.body.id;
  });

  it('3. produit un dossier de notification réglementaire', async () => {
    const res = await srv()
      .get(`/v1/incidents/${incidentId}/notification`)
      .set('Authorization', `Bearer ${await token(tenantId, ['analyst'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.applicable_count).toBeGreaterThan(0);
  });

  it('4. expose au moins une échéance en cours', async () => {
    const res = await srv()
      .get('/v1/incidents/deadlines')
      .set('Authorization', `Bearer ${await token(tenantId, ['analyst'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.open_incidents).toBeGreaterThan(0);
    expect(res.body.pending.length).toBeGreaterThan(0);
  });

  it('5. dérive la matrice de conformité du profil', async () => {
    const res = await srv()
      .get('/v1/compliance/matrix')
      .set('Authorization', `Bearer ${await token(tenantId, ['admin'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    const applic = Object.fromEntries(res.body.regimes.map((r: { id: string; applicable: boolean }) => [r.id, r.applicable]));
    expect(applic['cra-14']).toBe(true);
    expect(applic['nis2-23']).toBe(true);
  });

  it('6. agrège la posture dans la vue plateforme', async () => {
    const res = await srv()
      .get('/v1/platform/compliance')
      .set('Authorization', `Bearer ${await token(PLATFORM_TENANT, ['platform'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    const row = res.body.tenants.find((t: { id: string }) => t.id === tenantId);
    expect(row.declared).toBe(true);
  });

  it('7. exporte un relevé PDF valide', async () => {
    const res = await srv()
      .get('/v1/compliance/report.pdf')
      .set('Authorization', `Bearer ${await token(tenantId, ['admin'])}`)
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(res.status).toBe(HttpStatus.OK);
    expect((res.body as Buffer).subarray(0, PDF_MAGIC.length).toString('latin1')).toBe(PDF_MAGIC);
  });
});
