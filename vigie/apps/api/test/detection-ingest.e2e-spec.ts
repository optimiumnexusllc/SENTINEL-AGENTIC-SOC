import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { setupOidc, type OidcHarness } from './helpers/oidc-test';

const TENANT_A = '11111111-1111-1111-1111-111111111111';
const TENANT_B = '22222222-2222-2222-2222-222222222222';
const SEV_HIGH = 4;
const SEV_CRITICAL = 5;

function sprayDetection(tenantSlug: string, ip: string): object {
  return {
    tenant: tenantSlug,
    severity_id: SEV_HIGH,
    message: `Correlation pulverisation : ${ip}`,
    finding: { mitre: 'T1110.003', tactic: 'TA0006', rule_id: 'authentication_failed' },
    observables: [{ type: 'ip', value: ip }],
    metadata: { product: { name: 'sentinel', feature: 'Correlation' } },
  };
}

function exfilDetection(tenantSlug: string, host: string): object {
  return {
    tenant: tenantSlug,
    severity_id: SEV_CRITICAL,
    message: `Correlation exfiltration : ${host}`,
    finding: { mitre: 'T1041', tactic: 'TA0010', rule_id: 'network_egress' },
    observables: [{ type: 'host', value: host }],
    metadata: { product: { name: 'sentinel', feature: 'Correlation' } },
  };
}

function ransomwareDetection(tenantSlug: string, host: string): object {
  return {
    tenant: tenantSlug,
    severity_id: SEV_CRITICAL,
    message: `Donnees chiffrees pour impact : ${host}`,
    finding: { mitre: 'T1486', tactic: 'TA0040', rule_id: 'impact' },
    observables: [{ type: 'host', value: host }],
    metadata: { product: { name: 'sentinel', feature: 'Detection' } },
  };
}

describe('Ingestion détection SENTINEL (detections.<tenant> -> incident Vigie)', () => {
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
      `INSERT INTO tenant(id, slug, name) VALUES ($1,'tenant-a','A'), ($2,'tenant-b','B')`,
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

  const ingestToken = (): Promise<string> => oidc.sign({ sub: 'bridge', tenant: TENANT_A, roles: ['ingest'] });
  const analyst = (tenant: string): Promise<string> => oidc.sign({ sub: `u-${tenant}`, tenant, roles: ['analyst'] });
  const responder = (tenant: string): Promise<string> => oidc.sign({ sub: `r-${tenant}`, tenant, roles: ['responder'] });

  it('crée un incident dans le tenant résolu depuis le slug de l’enveloppe', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/ingest/detection')
      .set('Authorization', `Bearer ${await ingestToken()}`)
      .send(sprayDetection('tenant-a', '203.0.113.5'));
    expect(res.status).toBe(HttpStatus.CREATED);
    expect(res.body.kind).toBe('incident');
    expect(res.body.replayed).toBe(false);
    expect(res.body.id).toBeDefined();
  });

  it('est idempotent : la même détection rejouée ne crée pas de doublon', async () => {
    const payload = sprayDetection('tenant-a', '203.0.113.6');
    const first = await request(app.getHttpServer())
      .post('/v1/ingest/detection')
      .set('Authorization', `Bearer ${await ingestToken()}`)
      .send(payload);
    const second = await request(app.getHttpServer())
      .post('/v1/ingest/detection')
      .set('Authorization', `Bearer ${await ingestToken()}`)
      .send(payload);
    expect(second.status).toBe(HttpStatus.CREATED);
    expect(second.body.replayed).toBe(true);
    expect(second.body.id).toBe(first.body.id); // même incident
  });

  it('isole les incidents par tenant (A ne voit pas ceux de B)', async () => {
    await request(app.getHttpServer())
      .post('/v1/ingest/detection')
      .set('Authorization', `Bearer ${await ingestToken()}`)
      .send(sprayDetection('tenant-b', '198.51.100.9'))
      .expect(HttpStatus.CREATED);

    const a = await request(app.getHttpServer())
      .get('/v1/incidents')
      .set('Authorization', `Bearer ${await analyst(TENANT_A)}`);
    const refsA = a.body.map((i: { ref: string }) => i.ref);
    expect(refsA).toContain('SENTINEL-T1110.003-203.0.113.5');
    expect(refsA).not.toContain('SENTINEL-T1110.003-198.51.100.9'); // incident de B

    const b = await request(app.getHttpServer())
      .get('/v1/incidents')
      .set('Authorization', `Bearer ${await analyst(TENANT_B)}`);
    const refsB = b.body.map((i: { ref: string }) => i.ref);
    expect(refsB).toContain('SENTINEL-T1110.003-198.51.100.9');
    expect(refsB).not.toContain('SENTINEL-T1110.003-203.0.113.5');
  });

  it('boucle complète : la détection ingérée (S2) remonte en notification à scanner', async () => {
    // tenant-a a déjà au moins un incident S2 ouvert (ingéré plus haut). Un scan
    // doit produire l'alerte « incident grave en attente », prête pour le webhook.
    await request(app.getHttpServer())
      .post('/v1/notifications/scan')
      .set('Authorization', `Bearer ${await responder(TENANT_A)}`)
      .expect(HttpStatus.OK);

    const list = await request(app.getHttpServer())
      .get('/v1/notifications?open=1')
      .set('Authorization', `Bearer ${await responder(TENANT_A)}`);
    expect(list.status).toBe(HttpStatus.OK);
    const kinds = list.body.map((n: { kind: string }) => n.kind);
    expect(kinds).toContain('incident_critique_ouvert');
  });

  it('exfiltration (T1041) : incident marqué violation de données -> SOAR arme la notification réglementaire', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/ingest/detection')
      .set('Authorization', `Bearer ${await ingestToken()}`)
      .send(exfilDetection('tenant-a', 'web01'));
    expect(res.status).toBe(HttpStatus.CREATED);

    // La détection d'exfiltration a enrôlé le playbook « violation de données »
    // (notifier le DPO + armer le minuteur réglementaire RGPD art. 33), ce qu'un
    // personal_data=false systématique éteignait.
    const runs = await request(app.getHttpServer())
      .get('/v1/playbook-runs')
      .set('Authorization', `Bearer ${await responder(TENANT_A)}`);
    expect(runs.status).toBe(HttpStatus.OK);
    const forExfil = runs.body.filter((r: { finding_ref: string }) => r.finding_ref === 'SENTINEL-T1041-na');
    const playbookIds = forExfil.map((r: { playbook_id: string }) => r.playbook_id);
    expect(playbookIds).toContain('pb-data-breach');
  });

  it('rançongiciel (T1486) : incident marqué violation ET risque élevé (art. 34)', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/ingest/detection')
      .set('Authorization', `Bearer ${await ingestToken()}`)
      .send(ransomwareDetection('tenant-a', 'fs01'));
    expect(res.status).toBe(HttpStatus.CREATED);

    const list = await request(app.getHttpServer())
      .get('/v1/incidents')
      .set('Authorization', `Bearer ${await responder(TENANT_A)}`);
    expect(list.status).toBe(HttpStatus.OK);
    const inc = list.body.find((i: { ref: string }) => i.ref === 'SENTINEL-T1486-na');
    expect(inc?.personal_data).toBe(true); // perte de disponibilité = violation
    expect(inc?.high_risk).toBe(true); // irréversible -> risque élevé pour les droits
  });

  it('refuse l’ingestion sans le rôle ingest (403)', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/ingest/detection')
      .set('Authorization', `Bearer ${await analyst(TENANT_A)}`)
      .send(sprayDetection('tenant-a', '203.0.113.7'));
    expect(res.status).toBe(HttpStatus.FORBIDDEN);
    expect(res.headers['content-type']).toContain('application/problem+json');
  });

  it('refuse un tenant inconnu (404)', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/ingest/detection')
      .set('Authorization', `Bearer ${await ingestToken()}`)
      .send(sprayDetection('tenant-inexistant', '203.0.113.8'));
    expect(res.status).toBe(HttpStatus.NOT_FOUND);
  });
});
