import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { setupOidc, type OidcHarness } from './helpers/oidc-test';

const TENANT_A = 'b1b1b1b1-b1b1-b1b1-b1b1-b1b1b1b1b1b1';
const TENANT_B = 'b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2';
const MS_PER_DAY = 86_400_000;
const DAYS_2 = 2;
const THREE = 3;

describe('Largeur d’attaque — campagnes multi-techniques (bout en bout)', () => {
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
    await admin.query(`INSERT INTO tenant(id, slug, name) VALUES ($1,'ab-a','A'), ($2,'ab-b','B')`, [TENANT_A, TENANT_B]);
    const t0 = new Date(Date.now() - DAYS_2 * MS_PER_DAY).toISOString();
    const t1 = new Date(Date.now()).toISOString();
    // Tenant A : 3 techniques DISTINCTES sur la même IP source -> campagne multi-techniques.
    await admin.query(
      `INSERT INTO incident(tenant_id, ref, severity, status, aware_at, assigned_to)
       VALUES ($1,'SENTINEL-T1078-203.0.113.5','S2','open',$2,'a1'),
              ($1,'SENTINEL-T1068-203.0.113.5','S2','open',$2,'a1'),
              ($1,'SENTINEL-T1021-203.0.113.5','S2','open',$3,'a1')`,
      [TENANT_A, t0, t1],
    );
    // Tenant B : même IP mais une seule technique -> sous le seuil, et isolation.
    await admin.query(
      `INSERT INTO incident(tenant_id, ref, severity, status, aware_at, assigned_to)
       VALUES ($1,'SENTINEL-T1078-203.0.113.5','S2','open',$2,'b1')`,
      [TENANT_B, t1],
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

  it('expose la campagne multi-techniques du tenant A (3 techniques, une IP)', async () => {
    const token = await oidc.sign({ sub: 'u', tenant: TENANT_A, roles: ['analyst'] });
    const res = await request(app.getHttpServer())
      .get('/v1/dashboard/attack-breadth')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.count).toBe(1);
    expect(res.body.campaigns[0].entity).toBe('203.0.113.5');
    expect(res.body.campaigns[0].stageCount).toBe(THREE);
    expect(res.body.campaigns[0].multiStage).toBe(true);
  });

  it('isole par tenant : B (une seule technique) ne voit aucune campagne', async () => {
    const token = await oidc.sign({ sub: 'u', tenant: TENANT_B, roles: ['analyst'] });
    const res = await request(app.getHttpServer())
      .get('/v1/dashboard/attack-breadth')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.count).toBe(0);
  });

  it('pénalise la scorecard pour une campagne multi-techniques et la signale', async () => {
    const token = await oidc.sign({ sub: 'u', tenant: TENANT_A, roles: ['analyst'] });
    const res = await request(app.getHttpServer())
      .get('/v1/dashboard/scorecard')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.findings).toContain('1 entité(s) sous campagne multi-techniques (attaque multi-étapes)');
  });

  it('remonte la largeur dans la synthèse du rapport exécutif', async () => {
    const token = await oidc.sign({ sub: 'u', tenant: TENANT_A, roles: ['analyst'] });
    const res = await request(app.getHttpServer())
      .get('/v1/dashboard/report')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(HttpStatus.OK);
    const line = res.body.summary.some(
      (l: string) => l.includes('Menace (largeur)') && l.includes('203.0.113.5'),
    );
    expect(line).toBe(true);
  });
});
