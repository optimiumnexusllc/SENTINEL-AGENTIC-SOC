import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { setupOidc, type OidcHarness } from './helpers/oidc-test';

const TENANT_A = '11111111-1111-1111-1111-111111111111';
const TENANT_B = '22222222-2222-2222-2222-222222222222';
const PERIOD = '2026-11';
const BOTH_TENANTS = 2; // A et B

describe('Instantanés mensuels du rapport exécutif', () => {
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
    await admin.query(
      `INSERT INTO tenant(id, slug, name) VALUES ($1,'snap-a','A'), ($2,'snap-b','B')`,
      [TENANT_A, TENANT_B],
    );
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

  const platform = (): Promise<string> => oidc.sign({ sub: 'cron', tenant: TENANT_A, roles: ['platform'] });
  const analyst = (tenant: string): Promise<string> => oidc.sign({ sub: `u-${tenant}`, tenant, roles: ['analyst'] });

  it('la plateforme gèle un instantané pour tous les tenants actifs', async () => {
    const res = await request(app.getHttpServer())
      .post(`/v1/dashboard/report/snapshot-all?period=${PERIOD}`)
      .set('Authorization', `Bearer ${await platform()}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.period).toBe(PERIOD);
    expect(res.body.created).toBe(BOTH_TENANTS);
    expect(res.body.skipped).toBe(0);
  });

  it('est idempotent : une seconde génération ne crée aucun doublon', async () => {
    const res = await request(app.getHttpServer())
      .post(`/v1/dashboard/report/snapshot-all?period=${PERIOD}`)
      .set('Authorization', `Bearer ${await platform()}`);
    expect(res.body.created).toBe(0);
    expect(res.body.skipped).toBe(BOTH_TENANTS);
  });

  it('le tenant lit son historique et le rapport figé', async () => {
    const list = await request(app.getHttpServer())
      .get('/v1/dashboard/report/snapshots')
      .set('Authorization', `Bearer ${await analyst(TENANT_A)}`);
    expect(list.status).toBe(HttpStatus.OK);
    expect(list.body).toHaveLength(1);
    expect(list.body[0].period).toBe(PERIOD);

    const snap = await request(app.getHttpServer())
      .get(`/v1/dashboard/report/snapshots/${PERIOD}`)
      .set('Authorization', `Bearer ${await analyst(TENANT_A)}`);
    expect(snap.status).toBe(HttpStatus.OK);
    expect(snap.body.grade).toBeDefined();
    expect(typeof snap.body.score).toBe('number');
  });

  it('scelle l’instantané (condensat SHA-256) et vérifie son intégrité', async () => {
    const list = await request(app.getHttpServer())
      .get('/v1/dashboard/report/snapshots')
      .set('Authorization', `Bearer ${await analyst(TENANT_A)}`);
    expect(list.body[0].digest.startsWith('sha256:')).toBe(true);

    const verify = await request(app.getHttpServer())
      .get(`/v1/dashboard/report/snapshots/${PERIOD}/verify`)
      .set('Authorization', `Bearer ${await analyst(TENANT_A)}`);
    expect(verify.status).toBe(HttpStatus.OK);
    expect(verify.body.intact).toBe(true);
    expect(verify.body.digest).toBe(list.body[0].digest);
  });

  it('détecte une altération du rapport archivé (intact=false)', async () => {
    const admin = new Pool({
      host: process.env.PGHOST,
      port: Number(process.env.PGPORT) || undefined,
      database: process.env.PGDATABASE,
      user: process.env.PGADMINUSER || 'postgres',
      password: process.env.PGADMINPASSWORD,
    });
    // Falsifie le rapport en base SANS recalculer le sceau : le condensat ne colle plus.
    await admin.query(
      `UPDATE report_snapshot SET report = jsonb_set(report, '{title}', '"TITRE FALSIFIÉ"') WHERE tenant_id = $1 AND period = $2`,
      [TENANT_B, PERIOD],
    );
    await admin.end();

    const verify = await request(app.getHttpServer())
      .get(`/v1/dashboard/report/snapshots/${PERIOD}/verify`)
      .set('Authorization', `Bearer ${await analyst(TENANT_B)}`);
    expect(verify.status).toBe(HttpStatus.OK);
    expect(verify.body.intact).toBe(false); // l'altération est détectée
  });

  it('isole les instantanés par tenant (B n’a que le sien)', async () => {
    const list = await request(app.getHttpServer())
      .get('/v1/dashboard/report/snapshots')
      .set('Authorization', `Bearer ${await analyst(TENANT_B)}`);
    expect(list.body).toHaveLength(1);
  });

  it('renvoie 404 pour une période sans instantané', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/dashboard/report/snapshots/2020-01')
      .set('Authorization', `Bearer ${await analyst(TENANT_A)}`);
    expect(res.status).toBe(HttpStatus.NOT_FOUND);
  });

  it('la tendance compare le score courant au dernier instantané (none si aucun)', async () => {
    const admin = new Pool({
      host: process.env.PGHOST,
      port: Number(process.env.PGPORT) || undefined,
      database: process.env.PGDATABASE,
      user: process.env.PGADMINUSER || 'postgres',
      password: process.env.PGADMINPASSWORD,
    });
    // Tenant B n'a (après son instantané réel) qu'un score courant = 100 (état vide).
    // On force le score de son instantané de référence à REF_SCORE -> tendance « up ».
    const REF_SCORE = 60;
    await admin.query(
      `UPDATE report_snapshot SET report = jsonb_set(report, '{score}', $3::jsonb) WHERE tenant_id = $1 AND period = $2`,
      [TENANT_B, PERIOD, String(REF_SCORE)],
    );
    await admin.end();

    const up = await request(app.getHttpServer())
      .get('/v1/dashboard/trend')
      .set('Authorization', `Bearer ${await analyst(TENANT_B)}`);
    expect(up.status).toBe(HttpStatus.OK);
    expect(up.body.direction).toBe('up');
    expect(up.body.previous_score).toBe(REF_SCORE);
    expect(up.body.previous_period).toBe(PERIOD);
    expect(up.body.delta).toBeGreaterThan(0);
  });

  it('refuse snapshot-all sans le rôle platform (403)', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/dashboard/report/snapshot-all')
      .set('Authorization', `Bearer ${await analyst(TENANT_A)}`);
    expect(res.status).toBe(HttpStatus.FORBIDDEN);
  });
});
