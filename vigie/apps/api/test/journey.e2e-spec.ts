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

// Parcours analyste de bout en bout, à travers l'API + PostgreSQL + regtimer
// RÉELS : l'administrateur déclare son profil et enrôle un agent, une alerte
// Wazuh est ingérée, puis le constat priorisé et le dossier de notification
// réglementaire sont relus. Prouve que toutes les briques fonctionnent ENSEMBLE.

const TENANT = '77777777-7777-7777-7777-777777777777';
const LEVEL_CRITICAL = 12;
const LEVEL_VULN = 10;
const HEALTH_MAX_ATTEMPTS = 50;
const HEALTH_POLL_MS = 100;
const CVSS_HIGH = 9.1;
const EXPECTED_MIN_REGIMES = 3;

async function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = createServer();
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const { port } = srv.address() as AddressInfo;
      srv.close(() => resolve(port));
    });
  });
}

async function waitHealthy(url: string, attempt = 0): Promise<void> {
  try {
    const r = await fetch(`${url}/healthz`);
    if (r.status === HttpStatus.OK) return;
  } catch {
    // pas prêt
  }
  if (attempt >= HEALTH_MAX_ATTEMPTS) throw new Error('regtimer non démarré');
  await new Promise((r) => setTimeout(r, HEALTH_POLL_MS));
  return waitHealthy(url, attempt + 1);
}

describe('Parcours analyste de bout en bout', () => {
  let app: INestApplication;
  let oidc: OidcHarness;
  let regtimer: ChildProcess;

  beforeAll(async () => {
    const port = await freePort();
    regtimer = spawn('python3', ['-I', join(__dirname, '..', '..', 'regtimer', 'server.py')], {
      env: { ...process.env, REGTIMER_HOST: '127.0.0.1', REGTIMER_PORT: String(port) },
      stdio: 'ignore',
    });
    process.env.REGTIMER_URL = `http://127.0.0.1:${port}`;
    await waitHealthy(process.env.REGTIMER_URL);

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
    await admin.query(`INSERT INTO tenant(id, slug, name) VALUES ($1,'journey','Journey')`, [TENANT]);
    await admin.end();

    process.env.PGUSER = 'vigie_app';
    process.env.PGPASSWORD = 'vigie';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    regtimer?.kill('SIGTERM');
  });

  const token = (roles: string[]): Promise<string> => oidc.sign({ sub: 'analyst', tenant: TENANT, roles });
  const srv = (): ReturnType<typeof request> => request(app.getHttpServer());

  it('déroule le parcours complet : profil → enrôlement → ingestion → priorisation → notification', async () => {
    const admin = `Bearer ${await token(['admin'])}`;
    const ingest = `Bearer ${await token(['ingest'])}`;
    const analyst = `Bearer ${await token(['analyst'])}`;

    // 1) L'administrateur déclare le profil réglementaire du tenant.
    const profile = await srv()
      .put('/v1/admin/profile')
      .set('Authorization', admin)
      .send({ is_manufacturer: true, is_essential_entity: true, is_financial_entity: false });
    expect(profile.status).toBe(HttpStatus.OK);
    expect(profile.body.declared).toBe(true);

    // 2) ... et enrôle un agent.
    const enroll = await srv()
      .post('/v1/admin/agents')
      .set('Authorization', admin)
      .send({ agent_id: 'journey-agent' });
    expect(enroll.status).toBe(HttpStatus.CREATED);

    // 3) Une alerte Wazuh grave touchant des données personnelles est ingérée.
    const incidentAlert = {
      agent: { id: 'journey-agent' },
      rule: { id: '5710', level: LEVEL_CRITICAL, description: 'exfiltration', groups: ['gdpr'] },
    };
    const ing = await srv().post('/v1/ingest/wazuh').set('Authorization', ingest).send(incidentAlert);
    expect(ing.status).toBe(HttpStatus.CREATED);
    expect(ing.body.kind).toBe('incident');

    // 4) L'incident est visible, et 5) son dossier de notification est calculé.
    const incidents = await srv().get('/v1/incidents').set('Authorization', analyst);
    expect(incidents.status).toBe(HttpStatus.OK);
    const incidentId = incidents.body[0].id;
    const dossier = await srv().get(`/v1/incidents/${incidentId}/notification`).set('Authorization', analyst);
    expect(dossier.status).toBe(HttpStatus.OK);
    expect(dossier.body.profile_declared).toBe(true);
    const regimeIds = dossier.body.regimes.map((r: { id: string }) => r.id);
    expect(regimeIds).toContain('CRA_art14_incident');
    expect(regimeIds).toContain('NIS2_art23');
    expect(regimeIds).toContain('GDPR_art33');
    expect(dossier.body.applicable_count).toBeGreaterThanOrEqual(EXPECTED_MIN_REGIMES);

    // 6) Une alerte de vulnérabilité est ingérée, 7) puis relue priorisée.
    const vulnAlert = {
      agent: { id: 'journey-agent' },
      rule: { id: '23505', level: LEVEL_VULN, description: 'CVE détectée', groups: ['vulnerability-detector'] },
      data: { vulnerability: { cve: 'CVE-2026-9999', cvss3_score: CVSS_HIGH } },
    };
    const ingV = await srv().post('/v1/ingest/wazuh').set('Authorization', ingest).send(vulnAlert);
    expect(ingV.status).toBe(HttpStatus.CREATED);
    expect(ingV.body.kind).toBe('vulnerability');

    const vulns = await srv().get('/v1/vulnerabilities').set('Authorization', analyst);
    expect(vulns.status).toBe(HttpStatus.OK);
    const cve = vulns.body.find((v: { cve: string | null }) => v.cve === 'CVE-2026-9999');
    expect(cve).toBeDefined();
    expect(['P1', 'P2', 'P3', 'P4']).toContain(cve.band); // bande de priorité attribuée
  });
});
