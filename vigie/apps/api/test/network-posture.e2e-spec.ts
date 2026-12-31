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
});
