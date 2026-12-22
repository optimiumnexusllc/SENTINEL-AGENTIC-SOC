import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { setupOidc, type OidcHarness } from './helpers/oidc-test';

const TENANT_A = '55555555-5555-5555-5555-555555555555';
const TENANT_B = '66666666-6666-6666-6666-666666666666';
const ASSET_A = 'aaaaaaaa-0000-0000-0000-0000000000a1';
const ASSET_B = 'bbbbbbbb-0000-0000-0000-0000000000b1';

describe('API d’administration (enrôlement agent + profil réglementaire)', () => {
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
    await admin.query(`INSERT INTO tenant(id, slug, name) VALUES ($1,'adm-a','A'), ($2,'adm-b','B')`, [TENANT_A, TENANT_B]);
    await admin.query(`INSERT INTO asset(id, tenant_id, hostname) VALUES ($1,$2,'host-a'), ($3,$4,'host-b')`, [ASSET_A, TENANT_A, ASSET_B, TENANT_B]);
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

  it('enrôle un agent puis le liste (rôle admin)', async () => {
    const res = await srv()
      .post('/v1/admin/agents')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['admin'])}`)
      .send({ agent_id: 'agA-1', asset_id: ASSET_A });
    expect(res.status).toBe(HttpStatus.CREATED);
    expect(res.body.status).toBe('created');
    expect(res.body.asset_id).toBe(ASSET_A);

    const list = await srv().get('/v1/admin/agents').set('Authorization', `Bearer ${await token(TENANT_A, ['admin'])}`);
    expect(list.status).toBe(HttpStatus.OK);
    expect(list.body.map((a: { agent_id: string }) => a.agent_id)).toContain('agA-1');
  });

  it('est idempotent : ré-enrôler le même agent met à jour (pas de doublon)', async () => {
    const res = await srv()
      .post('/v1/admin/agents')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['admin'])}`)
      .send({ agent_id: 'agA-1', asset_id: null });
    expect(res.status).toBe(HttpStatus.CREATED);
    expect(res.body.status).toBe('updated');
  });

  it('refuse de revendiquer l’agent d’un autre tenant (409)', async () => {
    const res = await srv()
      .post('/v1/admin/agents')
      .set('Authorization', `Bearer ${await token(TENANT_B, ['admin'])}`)
      .send({ agent_id: 'agA-1' });
    expect(res.status).toBe(HttpStatus.CONFLICT);
    expect(res.headers['content-type']).toContain('application/problem+json');
  });

  it('refuse de lier un actif d’un autre tenant (400)', async () => {
    const res = await srv()
      .post('/v1/admin/agents')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['admin'])}`)
      .send({ agent_id: 'agA-2', asset_id: ASSET_B }); // actif de B
    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
  });

  it('interdit l’enrôlement sans le rôle admin (403)', async () => {
    const res = await srv()
      .post('/v1/admin/agents')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`)
      .send({ agent_id: 'agA-3' });
    expect(res.status).toBe(HttpStatus.FORBIDDEN);
  });

  it('déclare le profil réglementaire et le relit (isolé par tenant)', async () => {
    const put = await srv()
      .put('/v1/admin/profile')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['admin'])}`)
      .send({ is_manufacturer: true, is_essential_entity: true, is_financial_entity: false });
    expect(put.status).toBe(HttpStatus.OK);
    expect(put.body).toMatchObject({ is_manufacturer: true, is_essential_entity: true, declared: true });

    const getA = await srv().get('/v1/admin/profile').set('Authorization', `Bearer ${await token(TENANT_A, ['admin'])}`);
    expect(getA.body.is_essential_entity).toBe(true);

    // B n'a rien déclaré : profil par défaut, non déclaré (isolation).
    const getB = await srv().get('/v1/admin/profile').set('Authorization', `Bearer ${await token(TENANT_B, ['admin'])}`);
    expect(getB.body.declared).toBe(false);
    expect(getB.body.is_manufacturer).toBe(false);
  });

  it('rejette un profil mal typé (400) et exige le rôle admin (403)', async () => {
    const bad = await srv()
      .put('/v1/admin/profile')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['admin'])}`)
      .send({ is_manufacturer: 'oui', is_essential_entity: false, is_financial_entity: false });
    expect(bad.status).toBe(HttpStatus.BAD_REQUEST);

    const forbidden = await srv()
      .put('/v1/admin/profile')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`)
      .send({ is_manufacturer: true, is_essential_entity: true, is_financial_entity: true });
    expect(forbidden.status).toBe(HttpStatus.FORBIDDEN);
  });

  it('importe en masse un parc Wazuh : crée les actifs, enrôle, résultats par agent', async () => {
    // Un agent déjà détenu par B pour éprouver le conflit sans casser le lot.
    await srv().post('/v1/admin/agents').set('Authorization', `Bearer ${await token(TENANT_B, ['admin'])}`).send({ agent_id: 'wz-shared' });

    const res = await srv()
      .post('/v1/admin/agents/import')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['admin'])}`)
      .send({
        agents: [
          { agent_id: 'wz-001', hostname: 'srv-paie-01' },
          { agent_id: 'wz-002', hostname: 'srv-web-01', criticality: 'haute' },
          { agent_id: 'wz-shared' }, // détenu par B -> conflict
        ],
      });
    const EXPECTED_IMPORTED = 2;
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.imported).toBe(EXPECTED_IMPORTED);
    const results: { agent_id: string; status?: string; error?: string; asset_id?: string | null }[] = res.body.results;
    const find = (id: string): (typeof results)[number] | undefined => results.find((r) => r.agent_id === id);
    expect(find('wz-001')?.status).toBe('created');
    expect(find('wz-001')?.asset_id).toBeTruthy(); // actif créé depuis l'hôte
    expect(find('wz-shared')?.error).toBe('conflict');

    // Les actifs importés apparaissent, et l'import est idempotent (re-run -> updated).
    const list = await srv().get('/v1/assets').set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    expect(list.body.map((a: { hostname: string }) => a.hostname)).toEqual(expect.arrayContaining(['srv-paie-01', 'srv-web-01']));
    const again = await srv()
      .post('/v1/admin/agents/import')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['admin'])}`)
      .send({ agents: [{ agent_id: 'wz-001', hostname: 'srv-paie-01' }] });
    expect(again.body.results[0].status).toBe('updated');
  });

  it('refuse l’import sans rôle admin (403) et un corps vide (400)', async () => {
    const forbidden = await srv()
      .post('/v1/admin/agents/import')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`)
      .send({ agents: [{ agent_id: 'x' }] });
    expect(forbidden.status).toBe(HttpStatus.FORBIDDEN);

    const empty = await srv()
      .post('/v1/admin/agents/import')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['admin'])}`)
      .send({ agents: [] });
    expect(empty.status).toBe(HttpStatus.BAD_REQUEST);
  });
});
