import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import * as jwt from 'jsonwebtoken';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

const SECRET = process.env.AUTH_JWT_SECRET || 'test-secret';
const TENANT_A = '11111111-1111-1111-1111-111111111111';
const TENANT_B = '22222222-2222-2222-2222-222222222222';

function token(tenant: string): string {
  return jwt.sign({ sub: `user-${tenant}`, tenant, roles: ['admin'] }, SECRET, { expiresIn: '5m' });
}

describe('Assets (isolation tenant via RLS)', () => {
  let app: INestApplication;
  let assetB: string;

  beforeAll(async () => {
    // Setup administrateur (superutilisateur) : rôle applicatif + données de test.
    const admin = new Pool({
      host: process.env.PGHOST,
      port: Number(process.env.PGPORT) || undefined,
      database: process.env.PGDATABASE,
      user: process.env.PGADMINUSER || 'postgres',
      password: process.env.PGADMINPASSWORD,
    });
    await admin.query(`ALTER ROLE vigie_app WITH LOGIN PASSWORD 'vigie'`); // dev/CI uniquement
    await admin.query('TRUNCATE tenant RESTART IDENTITY CASCADE');
    await admin.query(
      `INSERT INTO tenant(id, slug, name) VALUES ($1,'tenant-a','A'), ($2,'tenant-b','B')`,
      [TENANT_A, TENANT_B],
    );
    await admin.query(`INSERT INTO asset(tenant_id, hostname) VALUES ($1,'a-host')`, [TENANT_A]);
    const b = await admin.query(
      `INSERT INTO asset(tenant_id, hostname) VALUES ($1,'b-host') RETURNING id`,
      [TENANT_B],
    );
    assetB = b.rows[0].id;
    await admin.end();

    // L'application se connecte comme rôle non privilégié -> la RLS s'applique.
    process.env.PGUSER = 'vigie_app';
    process.env.PGPASSWORD = 'vigie';
    process.env.AUTH_JWT_SECRET = SECRET;

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('liste uniquement les actifs du tenant courant', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/assets')
      .set('Authorization', `Bearer ${token(TENANT_A)}`);
    expect(res.status).toBe(HttpStatus.OK);
    const hosts = res.body.map((a: { hostname: string }) => a.hostname);
    expect(hosts).toContain('a-host');
    expect(hosts).not.toContain('b-host'); // isolation : A ne voit pas l'actif de B
  });

  it('renvoie 404 (et non 403) pour un actif d’un autre tenant', async () => {
    const res = await request(app.getHttpServer())
      .get(`/v1/assets/${assetB}`)
      .set('Authorization', `Bearer ${token(TENANT_A)}`);
    expect(res.status).toBe(HttpStatus.NOT_FOUND);
    expect(res.headers['content-type']).toContain('application/problem+json');
    expect(res.body.status).toBe(HttpStatus.NOT_FOUND);
    expect(res.body.title).toBeDefined();
  });

  it('expose l’identité du tenant via /me', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/me')
      .set('Authorization', `Bearer ${token(TENANT_A)}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.tenant).toBe(TENANT_A);
  });

  it('refuse sans jeton (401, problem+json)', async () => {
    const res = await request(app.getHttpServer()).get('/v1/assets');
    expect(res.status).toBe(HttpStatus.UNAUTHORIZED);
    expect(res.headers['content-type']).toContain('application/problem+json');
  });
});
