import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { setupOidc, type OidcHarness } from './helpers/oidc-test';

const TENANT_A = '77777777-7777-7777-7777-777777777777';
const TENANT_B = '88888888-8888-8888-8888-888888888888';

describe('Posture réseau (surface d’administration remontée par SENTINEL)', () => {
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
    await admin.query(`INSERT INTO tenant(id, slug, name) VALUES ($1,'np-a','A'), ($2,'np-b','B')`, [TENANT_A, TENANT_B]);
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

  it('renvoie 404 tant qu’aucune posture n’a été remontée (dégradation honnête)', async () => {
    const res = await srv()
      .get('/v1/admin/network-posture')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['admin'])}`);
    expect(res.status).toBe(HttpStatus.NOT_FOUND);
  });

  it('upsert une surface restreinte puis la relit', async () => {
    const put = await srv()
      .put('/v1/admin/network-posture')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['admin'])}`)
      .send({ admin_surface: 'restricted', admin_cidr: '203.0.113.0/24' });
    expect(put.status).toBe(HttpStatus.OK);
    expect(put.body.admin_surface).toBe('restricted');
    expect(put.body.admin_cidr).toBe('203.0.113.0/24');

    const get = await srv()
      .get('/v1/admin/network-posture')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['admin'])}`);
    expect(get.body.admin_surface).toBe('restricted');
    expect(get.body.admin_cidr).toBe('203.0.113.0/24');
  });

  it('force admin_cidr à null quand la surface est ouverte', async () => {
    const put = await srv()
      .put('/v1/admin/network-posture')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['admin'])}`)
      .send({ admin_surface: 'open', admin_cidr: '10.0.0.0/8' });
    expect(put.status).toBe(HttpStatus.OK);
    expect(put.body.admin_surface).toBe('open');
    expect(put.body.admin_cidr).toBeNull();
  });

  it('rejette une surface invalide (400)', async () => {
    const res = await srv()
      .put('/v1/admin/network-posture')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['admin'])}`)
      .send({ admin_surface: 'wide-open' });
    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
  });

  it('exige une plage quand la surface est restreinte (400)', async () => {
    const res = await srv()
      .put('/v1/admin/network-posture')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['admin'])}`)
      .send({ admin_surface: 'restricted' });
    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
  });

  it('isole les tenants : B ne voit pas la posture de A (404)', async () => {
    const res = await srv()
      .get('/v1/admin/network-posture')
      .set('Authorization', `Bearer ${await token(TENANT_B, ['admin'])}`);
    expect(res.status).toBe(HttpStatus.NOT_FOUND);
  });

  it('exige le rôle admin (403 sinon)', async () => {
    const res = await srv()
      .get('/v1/admin/network-posture')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    expect(res.status).toBe(HttpStatus.FORBIDDEN);
  });

  it('journalise l’historique seulement quand la posture change', async () => {
    const admin = async (): Promise<string> => token(TENANT_B, ['admin']);
    const put = async (surface: string, cidr: string | null): Promise<void> => {
      await srv().put('/v1/admin/network-posture').set('Authorization', `Bearer ${await admin()}`).send({ admin_surface: surface, admin_cidr: cidr });
    };
    await put('restricted', '10.0.0.0/8'); // changement 1 (première remontée)
    await put('restricted', '10.0.0.0/8'); // identique -> pas d'entrée
    await put('open', null); // changement 2
    await put('open', null); // identique -> pas d'entrée
    await put('restricted', '172.16.0.0/12'); // changement 3

    const hist = await srv().get('/v1/admin/network-posture/history').set('Authorization', `Bearer ${await admin()}`);
    expect(hist.status).toBe(HttpStatus.OK);
    const THREE = 3;
    expect(hist.body).toHaveLength(THREE); // 3 changements, pas 5 écritures
    expect(hist.body[0].admin_surface).toBe('restricted'); // plus récent d'abord
    expect(hist.body[0].admin_cidr).toBe('172.16.0.0/12');
  });

  it('isole l’historique par tenant (A ne voit pas celui de B)', async () => {
    const res = await srv().get('/v1/admin/network-posture/history').set('Authorization', `Bearer ${await token(TENANT_A, ['admin'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    // A n'a enregistré que les changements de ses propres tests (open puis null cidr) : aucun de B.
    const surfaces = (res.body as Array<{ admin_cidr: string | null }>).map((e) => e.admin_cidr);
    expect(surfaces).not.toContain('172.16.0.0/12');
  });
});
