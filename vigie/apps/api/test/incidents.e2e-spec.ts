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

const TENANT_A = '33333333-3333-3333-3333-333333333333';
const TENANT_B = '44444444-4444-4444-4444-444444444444';
const LEVEL_CRITICAL = 12; // -> incident S1 (sévère)
const HEALTH_MAX_ATTEMPTS = 50;
const HEALTH_POLL_MS = 100;

// Préfixe de date ISO en tête de chaîne : accepte "2026-12-16T03:40:00Z",
// rejette "16/12/2026". https://regex101.com/?regex=%5E%5Cd%7B4%7D-%5Cd%7B2%7D-%5Cd%7B2%7DT
const ISO_DATE_PREFIX = /^\d{4}-\d{2}-\d{2}T/;

// Alerte Wazuh "incident grave touchant des données personnelles" (groupe RGPD).
function gdprIncidentAlert(agentId: string): object {
  return { agent: { id: agentId }, rule: { id: '5710', level: LEVEL_CRITICAL, description: 'exfiltration', groups: ['gdpr', 'authentication_failures'] } };
}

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
    // service pas encore prêt : on réessaie
  }
  if (attempt >= HEALTH_MAX_ATTEMPTS) throw new Error('service regtimer non démarré à temps');
  await new Promise((r) => setTimeout(r, HEALTH_POLL_MS));
  return waitHealthy(url, attempt + 1);
}

describe('Boucle de notification réglementaire (ingestion -> reg_timer -> dossier)', () => {
  let app: INestApplication;
  let oidc: OidcHarness;
  let regtimer: ChildProcess;

  beforeAll(async () => {
    // 1) Vrai service regtimer (Python), démarré sur un port libre.
    const port = await freePort();
    const serverPath = join(__dirname, '..', '..', 'regtimer', 'server.py');
    regtimer = spawn('python3', ['-I', serverPath], {
      env: { ...process.env, REGTIMER_HOST: '127.0.0.1', REGTIMER_PORT: String(port) },
      stdio: 'ignore',
    });
    const regtimerUrl = `http://127.0.0.1:${port}`;
    process.env.REGTIMER_URL = regtimerUrl;
    await waitHealthy(regtimerUrl);

    // 2) Données : A déclare un profil (fabricant + entité essentielle), B non.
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
    await admin.query(`INSERT INTO tenant(id, slug, name) VALUES ($1,'inc-a','A'), ($2,'inc-b','B')`, [TENANT_A, TENANT_B]);
    await admin.query(`INSERT INTO agent(agent_id, tenant_id) VALUES ('inc-agent-a',$1), ('inc-agent-b',$2)`, [TENANT_A, TENANT_B]);
    await admin.query(
      `INSERT INTO tenant_profile(tenant_id, is_manufacturer, is_essential_entity) VALUES ($1, true, true)`,
      [TENANT_A],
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
    regtimer?.kill('SIGTERM');
  });

  const token = (tenant: string, roles: string[]): Promise<string> => oidc.sign({ sub: `u-${tenant}`, tenant, roles });

  async function ingestAndGetId(agentId: string, tenant: string): Promise<string> {
    const ing = await request(app.getHttpServer())
      .post('/v1/ingest/wazuh')
      .set('Authorization', `Bearer ${await token(tenant, ['ingest'])}`)
      .send(gdprIncidentAlert(agentId));
    expect(ing.status).toBe(HttpStatus.CREATED);
    expect(ing.body.kind).toBe('incident');
    const list = await request(app.getHttpServer())
      .get('/v1/incidents')
      .set('Authorization', `Bearer ${await token(tenant, ['analyst'])}`);
    expect(list.status).toBe(HttpStatus.OK);
    return list.body[0].id;
  }

  it('calcule les régimes applicables depuis le profil + l’incident (A : CRA+NIS2+RGPD)', async () => {
    const id = await ingestAndGetId('inc-agent-a', TENANT_A);
    const res = await request(app.getHttpServer())
      .get(`/v1/incidents/${id}/notification`)
      .set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.profile_declared).toBe(true);
    const ids = res.body.regimes.map((r: { id: string }) => r.id);
    expect(ids).toContain('CRA_art14_incident'); // A est fabricant + incident sévère
    expect(ids).toContain('NIS2_art23'); // A est entité essentielle + incident significatif
    expect(ids).toContain('GDPR_art33'); // données personnelles (groupe RGPD de l'alerte)
    // Une échéance 72 h datée et à venir est produite.
    const nis2 = res.body.regimes.find((r: { id: string }) => r.id === 'NIS2_art23');
    const notif = nis2.steps.find((s: { step: string }) => s.step === 'notification');
    expect(notif.deadline).toMatch(ISO_DATE_PREFIX);
    expect(notif.status.state).toBe('upcoming');
  });

  it('qualifie la nature de l’atteinte dans le dossier (rançongiciel -> disponibilité)', async () => {
    const SEV_CRITICAL = 5;
    const ing = await request(app.getHttpServer())
      .post('/v1/ingest/detection')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['ingest'])}`)
      .send({
        tenant: 'inc-a',
        severity_id: SEV_CRITICAL,
        message: 'Donnees chiffrees pour impact',
        finding: { mitre: 'T1486', tactic: 'TA0040', rule_id: 'impact' },
        observables: [{ type: 'host', value: 'fs01' }],
      });
    expect(ing.status).toBe(HttpStatus.CREATED);
    const list = await request(app.getHttpServer())
      .get('/v1/incidents')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    const inc = list.body.find((i: { ref: string }) => i.ref === 'SENTINEL-T1486-na');
    const res = await request(app.getHttpServer())
      .get(`/v1/incidents/${inc.id}/notification`)
      .set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.breach_nature).toBe('availability');
    expect(res.body.breach_guidance).toContain('disponibilité');
  });

  it('isole le dossier : B ne peut pas lire la notification d’un incident de A (404)', async () => {
    const id = await ingestAndGetId('inc-agent-a', TENANT_A);
    const res = await request(app.getHttpServer())
      .get(`/v1/incidents/${id}/notification`)
      .set('Authorization', `Bearer ${await token(TENANT_B, ['analyst'])}`);
    expect(res.status).toBe(HttpStatus.NOT_FOUND);
    expect(res.headers['content-type']).toContain('application/problem+json');
  });

  it('signale un profil non déclaré (B) : RGPD déclenché, pas CRA/NIS2', async () => {
    const id = await ingestAndGetId('inc-agent-b', TENANT_B);
    const res = await request(app.getHttpServer())
      .get(`/v1/incidents/${id}/notification`)
      .set('Authorization', `Bearer ${await token(TENANT_B, ['analyst'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.profile_declared).toBe(false);
    const ids = res.body.regimes.map((r: { id: string }) => r.id);
    expect(ids).toContain('GDPR_art33'); // dépend de l'incident, pas du profil
    expect(ids).not.toContain('CRA_art14_incident'); // B n'a pas déclaré être fabricant
    expect(ids).not.toContain('NIS2_art23'); // ni entité essentielle
  });

  it('agrège les échéances en cours des incidents ouverts, triées par urgence', async () => {
    await ingestAndGetId('inc-agent-a', TENANT_A); // incident ouvert, sévère, RGPD
    const res = await request(app.getHttpServer())
      .get('/v1/incidents/deadlines')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.open_incidents).toBeGreaterThanOrEqual(1);
    expect(res.body.pending.length).toBeGreaterThan(0);

    const first = res.body.pending[0];
    expect(first.incident_ref).toBeTruthy();
    expect(first.deadline).toMatch(ISO_DATE_PREFIX);
    const order = ['overdue', 'due_soon', 'upcoming'];
    expect(order).toContain(first.state);
    // Tri par urgence : les rangs d'état sont non décroissants.
    const ranks = res.body.pending.map((p: { state: string }) => order.indexOf(p.state));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
  });

  it('résumé SLA d’acquittement : un incident S1 frais est en attente (open)', async () => {
    await ingestAndGetId('inc-agent-a', TENANT_A);
    const res = await request(app.getHttpServer())
      .get('/v1/incidents/sla')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.open).toBeGreaterThanOrEqual(1);
    // ack_due = aware_at + 15 min (S1) : au moins due_soon, pas encore acquitté.
    expect(res.body.acknowledged).toBe(0);
    expect(res.body.by_severity.S1.open).toBeGreaterThanOrEqual(1);
  });

  it('acquittement : sort l’incident de l’attente et l’audite', async () => {
    const id = await ingestAndGetId('inc-agent-a', TENANT_A);
    const ack = await request(app.getHttpServer())
      .post(`/v1/incidents/${id}/ack`)
      .set('Authorization', `Bearer ${await token(TENANT_A, ['responder'])}`);
    expect(ack.status).toBe(HttpStatus.OK);
    expect(ack.body.acknowledged).toBe(true);

    const admin = new Pool({
      host: process.env.PGHOST,
      port: Number(process.env.PGPORT) || undefined,
      database: process.env.PGDATABASE,
      user: process.env.PGADMINUSER || 'postgres',
      password: process.env.PGADMINPASSWORD,
    });
    const a = await admin.query(`SELECT detail FROM audit_log WHERE action='incident_ack' AND tenant_id=$1 AND detail->>'id'=$2`, [TENANT_A, id]);
    await admin.end();
    expect(a.rowCount).toBe(1);
  });

  it('acquittement : réservé au rôle responder (403 sinon)', async () => {
    const id = await ingestAndGetId('inc-agent-a', TENANT_A);
    const res = await request(app.getHttpServer())
      .post(`/v1/incidents/${id}/ack`)
      .set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    expect(res.status).toBe(HttpStatus.FORBIDDEN);
  });

  it('acquittement : incident d’un autre tenant invisible (404)', async () => {
    const id = await ingestAndGetId('inc-agent-a', TENANT_A);
    const res = await request(app.getHttpServer())
      .post(`/v1/incidents/${id}/ack`)
      .set('Authorization', `Bearer ${await token(TENANT_B, ['responder'])}`);
    expect(res.status).toBe(HttpStatus.NOT_FOUND);
  });

  it('assignation : associe un analyste et l’audite', async () => {
    const id = await ingestAndGetId('inc-agent-a', TENANT_A);
    const res = await request(app.getHttpServer())
      .post(`/v1/incidents/${id}/assign`)
      .send({ assignee: 'analyste-7' })
      .set('Authorization', `Bearer ${await token(TENANT_A, ['responder'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.assigned_to).toBe('analyste-7');
    const admin = new Pool({
      host: process.env.PGHOST,
      port: Number(process.env.PGPORT) || undefined,
      database: process.env.PGDATABASE,
      user: process.env.PGADMINUSER || 'postgres',
      password: process.env.PGADMINPASSWORD,
    });
    const a = await admin.query(
      `SELECT detail FROM audit_log WHERE action='incident_assign' AND tenant_id=$1 AND detail->>'id'=$2`,
      [TENANT_A, id],
    );
    await admin.end();
    expect(a.rowCount).toBe(1);
  });

  it('assignation : refuse un assigné vide (400)', async () => {
    const id = await ingestAndGetId('inc-agent-a', TENANT_A);
    const res = await request(app.getHttpServer())
      .post(`/v1/incidents/${id}/assign`)
      .send({ assignee: '   ' })
      .set('Authorization', `Bearer ${await token(TENANT_A, ['responder'])}`);
    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
  });

  it('résolution : clôt l’incident, nourrit MTTR, et isole par tenant', async () => {
    const id = await ingestAndGetId('inc-agent-a', TENANT_A);
    // Un autre tenant ne peut pas résoudre l’incident de A (404).
    const foreign = await request(app.getHttpServer())
      .post(`/v1/incidents/${id}/resolve`)
      .set('Authorization', `Bearer ${await token(TENANT_B, ['responder'])}`);
    expect(foreign.status).toBe(HttpStatus.NOT_FOUND);

    const res = await request(app.getHttpServer())
      .post(`/v1/incidents/${id}/resolve`)
      .set('Authorization', `Bearer ${await token(TENANT_A, ['responder'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.resolved).toBe(true);

    const metrics = await request(app.getHttpServer())
      .get('/v1/incidents/metrics')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    expect(metrics.status).toBe(HttpStatus.OK);
    expect(metrics.body.resolved).toBeGreaterThanOrEqual(1);
    expect(metrics.body.mttr_minutes).not.toBeNull();
  });
});
