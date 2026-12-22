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
const LEVEL_S3 = 6;

function ransomwareAlert(agentId: string, level: number): object {
  return { agent: { id: agentId }, rule: { id: '100100', level, description: 'ransomware', groups: ['ransomware'] } };
}

describe('SOAR — exécution gouvernée des playbooks', () => {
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
    await admin.query(`INSERT INTO tenant(id, slug, name) VALUES ($1,'soar-a','A'), ($2,'soar-b','B')`, [TENANT_A, TENANT_B]);
    await admin.query(`INSERT INTO agent(agent_id, tenant_id) VALUES ('soar-a',$1), ('soar-b',$2)`, [TENANT_A, TENANT_B]);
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

  async function ingestAndLatestRun(agentId: string, level: number, tenant: string): Promise<string> {
    const ing = await srv().post('/v1/ingest/wazuh').set('Authorization', `Bearer ${await token(tenant, ['ingest'])}`).send(ransomwareAlert(agentId, level));
    expect(ing.status).toBe(HttpStatus.CREATED);
    const runs = await srv().get('/v1/playbook-runs').set('Authorization', `Bearer ${await token(tenant, ['analyst'])}`);
    expect(runs.status).toBe(HttpStatus.OK);
    return runs.body[0].id; // le plus récent
  }

  it('crée un run rançongiciel à l’ingestion, avec décisions déterministes', async () => {
    const runId = await ingestAndLatestRun('soar-a', LEVEL_S1, TENANT_A);
    const run = await srv().get(`/v1/playbook-runs/${runId}`).set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    expect(run.status).toBe(HttpStatus.OK);
    expect(run.body.run.playbook_id).toBe('pb-ransomware');
    const actions: { action_kind: string; decision: string }[] = run.body.actions;
    expect(actions.find((a) => a.action_kind === 'isolate_host')?.decision).toBe('needs_approval');
    expect(actions.find((a) => a.action_kind === 'open_ticket')?.decision).toBe('auto');
  });

  it('approuve une action à effet (4-eyes), rejoue la même décision, refuse l’opposée', async () => {
    const runId = await ingestAndLatestRun('soar-a', LEVEL_S1, TENANT_A);
    const run = await srv().get(`/v1/playbook-runs/${runId}`).set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    const isolate = run.body.actions.find((a: { action_kind: string }) => a.action_kind === 'isolate_host');

    const ok = await srv()
      .post(`/v1/playbook-runs/${runId}/actions/${isolate.id}/approve`)
      .set('Authorization', `Bearer ${await token(TENANT_A, ['responder'])}`);
    expect(ok.status).toBe(HttpStatus.CREATED);
    expect(ok.body.state).toBe('approved');
    expect(ok.body.decided_by).toBe('u-' + TENANT_A);

    // Rejeu de la MÊME décision (retransmission, double-clic) : idempotent —
    // même résultat, même horodatage de décision, pas de nouvelle écriture.
    const replay = await srv()
      .post(`/v1/playbook-runs/${runId}/actions/${isolate.id}/approve`)
      .set('Authorization', `Bearer ${await token(TENANT_A, ['responder'])}`);
    expect(replay.body.state).toBe('approved');
    expect(replay.body.decided_at).toBe(ok.body.decided_at);

    // Décision OPPOSÉE sur une action déjà approuvée : vrai conflit.
    const opposite = await srv()
      .post(`/v1/playbook-runs/${runId}/actions/${isolate.id}/reject`)
      .set('Authorization', `Bearer ${await token(TENANT_A, ['responder'])}`);
    expect(opposite.status).toBe(HttpStatus.CONFLICT);
  });

  it('interdit l’approbation sans le rôle responder (403)', async () => {
    const runId = await ingestAndLatestRun('soar-a', LEVEL_S1, TENANT_A);
    const run = await srv().get(`/v1/playbook-runs/${runId}`).set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    const openTicket = run.body.actions.find((a: { action_kind: string }) => a.action_kind === 'open_ticket');
    const res = await srv()
      .post(`/v1/playbook-runs/${runId}/actions/${openTicket.id}/approve`)
      .set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    expect(res.status).toBe(HttpStatus.FORBIDDEN);
  });

  it('refuse d’approuver une action bloquée par la garde (409)', async () => {
    // ransomware mais S3 : disable_account exige un constat grave -> bloqué.
    const runId = await ingestAndLatestRun('soar-a', LEVEL_S3, TENANT_A);
    const run = await srv().get(`/v1/playbook-runs/${runId}`).set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    const disable = run.body.actions.find((a: { action_kind: string; decision: string }) => a.action_kind === 'disable_account');
    expect(disable.decision).toBe('blocked');
    const res = await srv()
      .post(`/v1/playbook-runs/${runId}/actions/${disable.id}/approve`)
      .set('Authorization', `Bearer ${await token(TENANT_A, ['responder'])}`);
    expect(res.status).toBe(HttpStatus.CONFLICT);
  });

  it('isole les runs par tenant (B ne voit pas le run de A -> 404)', async () => {
    const runId = await ingestAndLatestRun('soar-a', LEVEL_S1, TENANT_A);
    const res = await srv().get(`/v1/playbook-runs/${runId}`).set('Authorization', `Bearer ${await token(TENANT_B, ['analyst'])}`);
    expect(res.status).toBe(HttpStatus.NOT_FOUND);
  });
});
