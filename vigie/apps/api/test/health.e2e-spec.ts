import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';

describe('Sondes de santé Kubernetes', () => {
  let app: INestApplication;

  beforeAll(async () => {
    const admin = new Pool({
      host: process.env.PGHOST,
      port: Number(process.env.PGPORT) || undefined,
      database: process.env.PGDATABASE,
      user: process.env.PGADMINUSER || 'postgres',
      password: process.env.PGADMINPASSWORD,
    });
    await admin.query(`ALTER ROLE vigie_app WITH LOGIN PASSWORD 'vigie'`);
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
});
