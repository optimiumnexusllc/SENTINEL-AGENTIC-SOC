import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { setupOidc, type OidcHarness } from './helpers/oidc-test';

const TENANT_A = '88888888-8888-8888-8888-888888888888';
const TENANT_B = '99999999-9999-9999-9999-999999999999';
const LEVEL_S1 = 12;
const DEFAULT_THRESHOLD_HOURS = 24;

function ransomwareAlert(agentId: string, level: number): object {
  return { agent: { id: agentId }, rule: { id: '100100', level, description: 'ransomware', groups: ['ransomware'] } };
}

interface PendingItem {
  actionId: string;
  actionKind: string;
  risk: string;
  playbookId: string;
  runId: string;
}

describe('SOAR — file d’approbation 4-eyes (transverse)', () => {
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
    await admin.query(`INSERT INTO tenant(id, slug, name) VALUES ($1,'pa-a','A'), ($2,'pa-b','B')`, [TENANT_A, TENANT_B]);
    await admin.query(`INSERT INTO agent(agent_id, tenant_id) VALUES ('pa-a',$1), ('pa-b',$2)`, [TENANT_A, TENANT_B]);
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

  const token = (tenant: string, roles: string[]): Promise<string> => oidc.sign({ sub: `u-${tenant}`, tenant, roles });
  const srv = (): ReturnType<typeof request> => request(app.getHttpServer());

  async function ingestRansomware(agentId: string, tenant: string): Promise<void> {
    const ing = await srv()
      .post('/v1/ingest/wazuh')
      .set('Authorization', `Bearer ${await token(tenant, ['ingest'])}`)
      .send(ransomwareAlert(agentId, LEVEL_S1));
    expect(ing.status).toBe(HttpStatus.CREATED);
  }

  it('remonte les actions needs_approval de tous les runs, avec resume', async () => {
    await ingestRansomware('pa-a', TENANT_A);
    const res = await srv()
      .get('/v1/playbook-runs/pending-approvals')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    const items: PendingItem[] = res.body.items;
    const isolate = items.find((i) => i.actionKind === 'isolate_host');
    expect(isolate).toBeDefined();
    expect(isolate?.risk).toBe('high');
    // Une action auto (open_ticket) ne figure JAMAIS dans la file.
    expect(items.find((i) => i.actionKind === 'open_ticket')).toBeUndefined();
    expect(res.body.summary.highRisk).toBeGreaterThanOrEqual(1);
    expect(res.body.summary.total).toBe(items.length);
    // Bloc SLA present (seuil par defaut) et age par action expose (horloge serveur).
    expect(res.body.sla.thresholdHours).toBe(DEFAULT_THRESHOLD_HOURS);
    expect(res.body.sla.pending).toBe(items.length);
    expect(typeof res.body.items[0].ageHours).toBe('number');
  });

  it('isole par tenant : B ne voit pas la file de A', async () => {
    const res = await srv()
      .get('/v1/playbook-runs/pending-approvals')
      .set('Authorization', `Bearer ${await token(TENANT_B, ['analyst'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.items.length).toBe(0);
    expect(res.body.summary.total).toBe(0);
  });

  it('une action approuvee quitte la file (plus proposed)', async () => {
    await ingestRansomware('pa-a', TENANT_A);
    const before = await srv()
      .get('/v1/playbook-runs/pending-approvals')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    const items: PendingItem[] = before.body.items;
    const target = items.find((i) => i.actionKind === 'isolate_host');
    expect(target).toBeDefined();
    const id = target as PendingItem;

    const ok = await srv()
      .post(`/v1/playbook-runs/${id.runId}/actions/${id.actionId}/approve`)
      .set('Authorization', `Bearer ${await token(TENANT_A, ['responder'])}`);
    expect(ok.status).toBe(HttpStatus.CREATED);

    const after = await srv()
      .get('/v1/playbook-runs/pending-approvals')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    const still: PendingItem[] = after.body.items;
    expect(still.find((i) => i.actionId === id.actionId)).toBeUndefined();
  });

  it('décision idempotente par état : rejouer approuver est sûr, décider l’inverse est un conflit', async () => {
    // Tenant B : file vierge (aucune ingestion avant), l'action isolate_host y est donc
    // bien proposee et non deja consommee par un test precedent.
    await ingestRansomware('pa-b', TENANT_B);
    const queue = await srv()
      .get('/v1/playbook-runs/pending-approvals')
      .set('Authorization', `Bearer ${await token(TENANT_B, ['analyst'])}`);
    const target = (queue.body.items as PendingItem[]).find((i) => i.actionKind === 'isolate_host');
    expect(target).toBeDefined();
    const id = target as PendingItem;
    const approve = (): request.Test =>
      srv().post(`/v1/playbook-runs/${id.runId}/actions/${id.actionId}/approve`);
    const reject = (): request.Test =>
      srv().post(`/v1/playbook-runs/${id.runId}/actions/${id.actionId}/reject`);
    const bearer = async (): Promise<string> => `Bearer ${await token(TENANT_B, ['responder'])}`;

    const first = await approve().set('Authorization', await bearer());
    expect(first.status).toBe(HttpStatus.CREATED);
    // Rejouer la MEME décision : sûr, aucun double effet (replayed -> meme etat renvoye).
    const replay = await approve().set('Authorization', await bearer());
    expect(replay.status).toBe(HttpStatus.CREATED);
    expect(replay.body.state).toBe(first.body.state);
    // Décider dans l'AUTRE sens apres coup : conflit, pas de bascule silencieuse.
    const flip = await reject().set('Authorization', await bearer());
    expect(flip.status).toBe(HttpStatus.CONFLICT);
  });
});
