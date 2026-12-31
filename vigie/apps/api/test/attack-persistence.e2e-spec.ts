import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { setupOidc, type OidcHarness } from './helpers/oidc-test';

const TENANT = 'a9a9a9a9-a9a9-a9a9-a9a9-a9a9a9a9a9a9';
const MS_PER_DAY = 86_400_000;
const MS_PER_HOUR = 3_600_000;
const DAYS_3 = 3;
const HOURS_2 = 2;
const TWO = 2;
const SEV_HIGH = 4;
const SCORE_ONLY_PERSISTENCE = 94; // 100 - 6 (une chaîne persistante), incidents assignés
const PERSISTENCE_FINDING = '1 chaîne(s) d’attaque persistante(s) (campagne active > 24 h)';

describe('Persistance d’attaque (pénalité de scorecard, bout en bout)', () => {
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
    await admin.query(`INSERT INTO tenant(id, slug, name) VALUES ($1,'ap-a','A')`, [TENANT]);
    // Deux détections SENTINEL sur la même technique parente (T1110), espacées de ~3 j, la
    // dernière récente : campagne soutenue et encore active. Assignées -> aucune pénalité
    // d'absence d'analyste, pour isoler la seule pénalité de persistance.
    const first = new Date(Date.now() - DAYS_3 * MS_PER_DAY).toISOString();
    const last = new Date(Date.now() - HOURS_2 * MS_PER_HOUR).toISOString();
    await admin.query(
      `INSERT INTO incident(tenant_id, ref, severity, status, aware_at, assigned_to)
       VALUES ($1,'SENTINEL-T1110.003-203.0.113.5','S2','open',$2,'analyst1'),
              ($1,'SENTINEL-T1110-203.0.113.5','S2','open',$3,'analyst1')`,
      [TENANT, first, last],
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

  it('pénalise la scorecard pour une chaîne d’attaque persistante et la signale', async () => {
    const token = await oidc.sign({ sub: 'u', tenant: TENANT, roles: ['analyst'] });
    const res = await request(app.getHttpServer())
      .get('/v1/dashboard/scorecard')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.findings).toContain(PERSISTENCE_FINDING);
    expect(res.body.score).toBe(SCORE_ONLY_PERSISTENCE);
  });

  it('expose la campagne à l’analyste via GET /dashboard/attack-persistence (technique T1110)', async () => {
    const token = await oidc.sign({ sub: 'u', tenant: TENANT, roles: ['analyst'] });
    const res = await request(app.getHttpServer())
      .get('/v1/dashboard/attack-persistence')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.count).toBe(1);
    expect(res.body.chains).toHaveLength(1);
    expect(res.body.chains[0].technique).toBe('T1110');
    expect(res.body.chains[0].count).toBe(TWO);
    expect(res.body.chains[0].span_days).toBeGreaterThanOrEqual(TWO);
  });

  it('remonte la menace dans la synthèse du rapport exécutif (lecture direction)', async () => {
    const token = await oidc.sign({ sub: 'u', tenant: TENANT, roles: ['analyst'] });
    const res = await request(app.getHttpServer())
      .get('/v1/dashboard/report')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(HttpStatus.OK);
    const menace = res.body.summary.some(
      (line: string) => line.includes('Menace') && line.includes('T1110'),
    );
    expect(menace).toBe(true);
  });

  it('arme la réponse SOAR « campagne persistante » à l’ingestion d’une détection prolongeant la campagne', async () => {
    // Nouvelle détection SENTINEL (même chaîne T1110) : à l'ingestion, la persistance du tenant
    // est déjà établie (incidents semés 3 j d'écart) -> un run pb-persistent-campaign est créé.
    const ingestToken = await oidc.sign({ sub: 'i', tenant: TENANT, roles: ['ingest'] });
    const ingest = await request(app.getHttpServer())
      .post('/v1/ingest/detection')
      .set('Authorization', `Bearer ${ingestToken}`)
      .send({
        tenant: 'ap-a',
        severity_id: SEV_HIGH,
        message: 'Correlation pulverisation : 203.0.113.9',
        finding: { mitre: 'T1110.003', tactic: 'TA0006', rule_id: 'authentication_failed' },
        observables: [{ type: 'ip', value: '203.0.113.9' }],
        metadata: { product: { name: 'sentinel', feature: 'Correlation' } },
      });
    expect(ingest.status).toBe(HttpStatus.CREATED);

    const analystToken = await oidc.sign({ sub: 'u', tenant: TENANT, roles: ['analyst'] });
    const runs = await request(app.getHttpServer())
      .get('/v1/playbook-runs')
      .set('Authorization', `Bearer ${analystToken}`);
    expect(runs.status).toBe(HttpStatus.OK);
    const ids = runs.body.map((r: { playbook_id: string }) => r.playbook_id);
    expect(ids).toContain('pb-persistent-campaign');
  });
});
