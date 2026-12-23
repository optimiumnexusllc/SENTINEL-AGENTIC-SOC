import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { setupOidc, type OidcHarness } from './helpers/oidc-test';

const TENANT = 'c1c1c1c1-cccc-4ccc-8ccc-cccccccccccc';

describe('État du cluster (conscience de rôle + élection de leader)', () => {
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
    await admin.query(`INSERT INTO tenant(id, slug, name) VALUES ($1,'cl-a','A')`, [TENANT]);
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

  const srv = (): ReturnType<typeof request> => request(app.getHttpServer());
  const token = (roles: string[]): Promise<string> => oidc.sign({ sub: 'op', tenant: TENANT, roles });

  it('expose le rôle du nœud, les réplicas et la capacité d’élection (rôle plateforme)', async () => {
    const res = await srv().get('/v1/cluster/status').set('Authorization', `Bearer ${await token(['platform'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.node_role).toBe('primary'); // base de test = primaire
    expect(res.body.in_recovery).toBe(false);
    expect(typeof res.body.instance).toBe('string');
    expect(res.body.leadership_capable).toBe(true); // l'advisory lock a bien été pris puis relâché
    expect(typeof res.body.at).toBe('string');
  });

  it('réserve la supervision au rôle admin ou plateforme (403 sinon)', async () => {
    const res = await srv().get('/v1/cluster/status').set('Authorization', `Bearer ${await token(['analyst'])}`);
    expect(res.status).toBe(HttpStatus.FORBIDDEN);
  });
});
