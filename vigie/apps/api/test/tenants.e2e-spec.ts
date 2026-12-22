import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { setupOidc, type OidcHarness } from './helpers/oidc-test';

const PLATFORM_TENANT = 'f0f0f0f0-ffff-4fff-8fff-ffffffffffff'; // le tenant du jeton plateforme est ignoré

describe('Onboarding tenant (self-service, rôle plateforme)', () => {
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
  const platform = async (): Promise<string> => `Bearer ${await token(PLATFORM_TENANT, ['platform'])}`;

  it('provisionne un tenant avec son profil réglementaire initial', async () => {
    const res = await srv()
      .post('/v1/tenants')
      .set('Authorization', await platform())
      .send({ slug: 'acme', name: 'Acme Corp', profile: { is_essential_entity: true } });
    expect(res.status).toBe(HttpStatus.CREATED);
    expect(res.body.slug).toBe('acme');
    expect(res.body.provisioning.tenant_claim).toBe(res.body.id);

    // Le profil a bien été initialisé SOUS le nouveau tenant (RLS WITH CHECK) :
    const prof = await srv()
      .get('/v1/admin/profile')
      .set('Authorization', `Bearer ${await token(res.body.id, ['admin'])}`);
    expect(prof.status).toBe(HttpStatus.OK);
    expect(prof.body.declared).toBe(true);
    expect(prof.body.is_essential_entity).toBe(true);
  });

  it('refuse un slug déjà pris (409) et un slug invalide (400)', async () => {
    await srv().post('/v1/tenants').set('Authorization', await platform()).send({ slug: 'dup', name: 'Un' });
    const conflict = await srv().post('/v1/tenants').set('Authorization', await platform()).send({ slug: 'dup', name: 'Deux' });
    expect(conflict.status).toBe(HttpStatus.CONFLICT);

    const bad = await srv().post('/v1/tenants').set('Authorization', await platform()).send({ slug: 'Acme', name: 'X' });
    expect(bad.status).toBe(HttpStatus.BAD_REQUEST);
  });

  it('réserve création et liste au rôle plateforme (403 sinon)', async () => {
    const adminToken = `Bearer ${await token(PLATFORM_TENANT, ['admin'])}`;
    const post = await srv().post('/v1/tenants').set('Authorization', adminToken).send({ slug: 'x1', name: 'X' });
    expect(post.status).toBe(HttpStatus.FORBIDDEN);
    const get = await srv().get('/v1/tenants').set('Authorization', adminToken);
    expect(get.status).toBe(HttpStatus.FORBIDDEN);
  });

  it('liste les tenants (plateforme)', async () => {
    const res = await srv().get('/v1/tenants').set('Authorization', await platform());
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.map((t: { slug: string }) => t.slug)).toEqual(expect.arrayContaining(['acme', 'dup']));
  });
});
