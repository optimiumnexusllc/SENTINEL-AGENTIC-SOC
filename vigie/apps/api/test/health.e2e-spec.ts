import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

describe('Sondes de santé Kubernetes', () => {
  let app: INestApplication;
  let admin: Pool;

  beforeAll(async () => {
    admin = new Pool({
      host: process.env.PGHOST,
      port: Number(process.env.PGPORT) || undefined,
      database: process.env.PGDATABASE,
      user: process.env.PGADMINUSER || 'postgres',
      password: process.env.PGADMINPASSWORD,
    });
    await admin.query(`ALTER ROLE vigie_app WITH LOGIN PASSWORD 'vigie'`);
    process.env.PGUSER = 'vigie_app';
    process.env.PGPASSWORD = 'vigie';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.init();
  });

  afterAll(async () => {
    await admin?.end();
    await app?.close();
  });

  it('expose /healthz sans jeton (liveness)', async () => {
    const res = await request(app.getHttpServer()).get('/healthz');
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.status).toBe('ok');
  });

  it('expose /readyz sans jeton et vérifie la base (readiness)', async () => {
    const res = await request(app.getHttpServer()).get('/readyz');
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.status).toBe('ready');
  });

  it('garde le reste de l’API protégé (401 sans jeton sur /v1/me)', async () => {
    const res = await request(app.getHttpServer()).get('/v1/me');
    expect(res.status).toBe(HttpStatus.UNAUTHORIZED);
  });

  it('expose /integrityz sans jeton et renvoie ok sur une chaîne intègre', async () => {
    await admin.query('TRUNCATE export_log RESTART IDENTITY');
    const res = await request(app.getHttpServer()).get('/integrityz');
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.status).toBe('ok');
  });

  it('fail-closed : /integrityz renvoie 503 quand le registre est rompu', async () => {
    // Injection d'une entrée dont l'entry_hash ne correspond pas au recalcul :
    // la chaîne est rompue et la sonde doit basculer en 503 (alerte).
    await admin.query('TRUNCATE export_log RESTART IDENTITY');
    await admin.query(
      `INSERT INTO export_log (actor, index_digest, reports, prev_hash, entry_hash)
       VALUES ('tester', 'deadbeef', 1, NULL, 'entry-hash-invalide')`,
    );
    const res = await request(app.getHttpServer()).get('/integrityz');
    expect(res.status).toBe(HttpStatus.SERVICE_UNAVAILABLE);
    await admin.query('TRUNCATE export_log RESTART IDENTITY');
  });
});
