import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { setupOidc, type OidcHarness } from './helpers/oidc-test';

const TENANT_A = 'c7c7c7c7-cccc-4ccc-8ccc-cccccccccccc';
const TENANT_B = 'c8c8c8c8-cccc-4ccc-8ccc-cccccccccccc';
const ASSET_A = 'a7a7a7a7-cccc-4ccc-8ccc-cccccccccccc';
const CVE = 'CVE-2026-KEV';
const CVSS = 7;
const LEVEL_VULN = 10;
const BULK_EPSS = 0.8;
const BULK_COUNT = 2;
const DAY_MS = 86400000;
const HOUR_MS = 3600000;
const ACCEPT_DAYS = 30;
const futureIso = (ms: number): string => new Date(Date.now() + ms).toISOString();

describe('Enrichissement CTI (exploit -> priorité)', () => {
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
    await admin.query('DELETE FROM cti_signal');
    await admin.query(`INSERT INTO tenant(id, slug, name) VALUES ($1,'cti-a','A'), ($2,'cti-b','B')`, [TENANT_A, TENANT_B]);
    // Actif exposé Internet -> l'override KEV+Internet s'applique.
    await admin.query(
      `INSERT INTO asset(id, tenant_id, hostname, criticality, exposure, active) VALUES ($1,$2,'web','moyenne','internet',true)`,
      [ASSET_A, TENANT_A],
    );
    await admin.query(`INSERT INTO agent(agent_id, tenant_id, asset_id) VALUES ('cti-a',$1,$2)`, [TENANT_A, ASSET_A]);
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

  const ingestVuln = async (): Promise<void> => {
    const res = await srv()
      .post('/v1/ingest/wazuh')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['ingest'])}`)
      .send({ agent: { id: 'cti-a' }, rule: { id: '1', level: LEVEL_VULN, description: 'cve', groups: ['vulnerability-detector'] }, data: { vulnerability: { cve: CVE, cvss3_score: CVSS } } });
    expect(res.status).toBe(HttpStatus.CREATED);
  };
  const bandOf = async (): Promise<string> => {
    const list = await srv().get('/v1/vulnerabilities').set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    return list.body.find((v: { cve: string | null }) => v.cve === CVE)?.band;
  };

  it('élève la priorité après un signal KEV, via recalcul (override KEV+Internet -> P1)', async () => {
    await ingestVuln();
    const before = await bandOf();
    expect(before).not.toBe('P1'); // sans CTI : sous P1

    const cti = await srv().post('/v1/cti').set('Authorization', `Bearer ${await token(TENANT_A, ['cti'])}`).send({ cve: CVE, kev: true });
    expect(cti.status).toBe(HttpStatus.OK);

    const rec = await srv().post('/v1/vulnerabilities/recompute').set('Authorization', `Bearer ${await token(TENANT_A, ['responder'])}`);
    expect(rec.status).toBe(HttpStatus.OK);
    expect(rec.body.recomputed).toBeGreaterThanOrEqual(1);
    expect(rec.body.changed).toBeGreaterThanOrEqual(1);
    expect(await bandOf()).toBe('P1');
  });

  it('enrichit dès l’ingestion quand le signal CTI existe déjà', async () => {
    await srv().post('/v1/cti').set('Authorization', `Bearer ${await token(TENANT_A, ['cti'])}`).send({ cve: CVE, kev: true });
    await ingestVuln(); // nouvelle occurrence, CTI déjà posé
    expect(await bandOf()).toBe('P1');
  });

  it('garde l’écriture CTI et le recalcul derrière des rôles (403)', async () => {
    const cti = await srv().post('/v1/cti').set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`).send({ cve: CVE, kev: true });
    expect(cti.status).toBe(HttpStatus.FORBIDDEN);
    const rec = await srv().post('/v1/vulnerabilities/recompute').set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    expect(rec.status).toBe(HttpStatus.FORBIDDEN);
  });

  it('isole le recalcul par tenant (B n’a rien à recalculer)', async () => {
    const rec = await srv().post('/v1/vulnerabilities/recompute').set('Authorization', `Bearer ${await token(TENANT_B, ['responder'])}`);
    expect(rec.status).toBe(HttpStatus.OK);
    expect(rec.body.recomputed).toBe(0);
  });

  it('expose la fraîcheur du signal : présent et frais après écriture', async () => {
    await srv().post('/v1/cti').set('Authorization', `Bearer ${await token(TENANT_A, ['cti'])}`).send({ cve: CVE, kev: true });
    const res = await srv().get(`/v1/cti/${CVE}`).set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.present).toBe(true);
    expect(res.body.kev).toBe(true);
    expect(res.body.stale).toBe(false);
    expect(typeof res.body.age_seconds).toBe('number');
    expect(res.body.as_of).not.toBeNull();
  });

  it('CVE sans renseignement : present=false, non périmé, âge null', async () => {
    const res = await srv().get('/v1/cti/CVE-2026-INCONNU').set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.present).toBe(false);
    expect(res.body.stale).toBe(false);
    expect(res.body.age_seconds).toBeNull();
    expect(res.body.as_of).toBeNull();
  });

  it('recompute signale les priorités reposant sur un renseignement périmé (stale_cti)', async () => {
    const admin = new Pool({
      host: process.env.PGHOST,
      port: Number(process.env.PGPORT) || undefined,
      database: process.env.PGDATABASE,
      user: process.env.PGADMINUSER || 'postgres',
      password: process.env.PGADMINPASSWORD,
    });
    // Antidate le signal de 30 jours -> au-delà du seuil de 7 j.
    await admin.query(`UPDATE cti_signal SET updated_at = now() - interval '30 days' WHERE cve = $1`, [CVE]);
    await admin.end();

    const rec = await srv().post('/v1/vulnerabilities/recompute').set('Authorization', `Bearer ${await token(TENANT_A, ['responder'])}`);
    expect(rec.status).toBe(HttpStatus.OK);
    expect(rec.body.stale_cti).toBeGreaterThanOrEqual(1);
    // Le signal périmé ne casse pas le score : KEV+Internet reste P1.
    expect(await bandOf()).toBe('P1');
  });

  it('upsert en lot : écrit plusieurs signaux, lisibles ensuite', async () => {
    const body = {
      signals: [
        { cve: 'CVE-2026-BULK1', kev: true, epss: BULK_EPSS },
        { cve: 'CVE-2026-BULK2', exploited: true },
      ],
    };
    const res = await srv().post('/v1/cti/bulk').set('Authorization', `Bearer ${await token(TENANT_A, ['cti'])}`).send(body);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.upserted).toBe(BULK_COUNT);
    const one = await srv().get('/v1/cti/CVE-2026-BULK1').set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    expect(one.body.present).toBe(true);
    expect(one.body.kev).toBe(true);
  });

  it('upsert en lot : réservé au rôle cti (403)', async () => {
    const res = await srv().post('/v1/cti/bulk').set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`).send({ signals: [{ cve: 'CVE-X' }] });
    expect(res.status).toBe(HttpStatus.FORBIDDEN);
  });

  it('upsert en lot : un élément invalide rejette TOUT le lot (atomicité, rien écrit)', async () => {
    const body = { signals: [{ cve: 'CVE-2026-ATOMIC-OK' }, { kev: true }] }; // 2e sans cve
    const res = await srv().post('/v1/cti/bulk').set('Authorization', `Bearer ${await token(TENANT_A, ['cti'])}`).send(body);
    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
    // Le 1er élément valide ne doit PAS avoir été écrit (tout ou rien).
    const check = await srv().get('/v1/cti/CVE-2026-ATOMIC-OK').set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    expect(check.body.present).toBe(false);
  });

  it('résumé SLA : signale un dépassement après antédatage de l’échéance', async () => {
    const admin = new Pool({
      host: process.env.PGHOST,
      port: Number(process.env.PGPORT) || undefined,
      database: process.env.PGDATABASE,
      user: process.env.PGADMINUSER || 'postgres',
      password: process.env.PGADMINPASSWORD,
    });
    // Échéance dans le passé sur la vulnérabilité ouverte du tenant A.
    await admin.query(`UPDATE vulnerability SET sla_due = now() - interval '2 days', state = 'open' WHERE tenant_id = $1 AND cve = $2`, [TENANT_A, CVE]);
    await admin.end();

    const res = await srv().get('/v1/vulnerabilities/sla').set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.open).toBeGreaterThanOrEqual(1);
    expect(res.body.overdue).toBeGreaterThanOrEqual(1);
    // La vulnérabilité KEV+Internet est en P1 : le dépassement est ventilé en P1.
    expect(res.body.by_band.P1.overdue).toBeGreaterThanOrEqual(1);
  });

  it('résumé SLA : isolé par tenant (B ne voit pas les dépassements de A)', async () => {
    const res = await srv().get('/v1/vulnerabilities/sla').set('Authorization', `Bearer ${await token(TENANT_B, ['analyst'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.open).toBe(0);
    expect(res.body.overdue).toBe(0);
  });

  const vulnIdOf = async (): Promise<string> => {
    const list = await srv().get('/v1/vulnerabilities').set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    return list.body.find((v: { cve: string | null }) => v.cve === CVE)?.id;
  };

  it('acceptation de risque : exige justification + échéance, et sort la vuln du SLA', async () => {
    const id = await vulnIdOf();
    const until = futureIso(ACCEPT_DAYS * DAY_MS);
    const res = await srv()
      .post(`/v1/vulnerabilities/${id}/accept`)
      .set('Authorization', `Bearer ${await token(TENANT_A, ['responder'])}`)
      .send({ reason: 'correctif planifié au prochain cycle', until });
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.state).toBe('accepted');
    // Acceptée dans les temps -> ne compte plus comme overdue.
    const sla = await srv().get('/v1/vulnerabilities/sla').set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    expect(sla.body.overdue).toBe(0);

    // La décision est journalisée (piste d'audit).
    const admin = new Pool({
      host: process.env.PGHOST,
      port: Number(process.env.PGPORT) || undefined,
      database: process.env.PGDATABASE,
      user: process.env.PGADMINUSER || 'postgres',
      password: process.env.PGADMINPASSWORD,
    });
    const audit = await admin.query(`SELECT actor, detail FROM audit_log WHERE action='risk_accept' AND tenant_id=$1 ORDER BY at DESC LIMIT 1`, [TENANT_A]);
    await admin.end();
    expect(audit.rowCount).toBe(1);
    expect(audit.rows[0].detail.id).toBe(id);
    expect(audit.rows[0].detail.reason).toContain('correctif');
  });

  it('registre des acceptations : liste la vuln acceptée avec son statut', async () => {
    const res = await srv().get('/v1/vulnerabilities/accepted').set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    const entry = res.body.find((r: { cve: string | null }) => r.cve === CVE);
    expect(entry).toBeDefined();
    expect(entry.accepted_reason).toContain('correctif');
    expect(['active', 'expiring_soon']).toContain(entry.status);
  });

  it('registre des acceptations : isolé par tenant (B ne voit rien)', async () => {
    const res = await srv().get('/v1/vulnerabilities/accepted').set('Authorization', `Bearer ${await token(TENANT_B, ['analyst'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body).toHaveLength(0);
  });

  it('acceptation : rejet d’une justification/échéance invalide (400)', async () => {
    const id = await vulnIdOf();
    const res = await srv()
      .post(`/v1/vulnerabilities/${id}/accept`)
      .set('Authorization', `Bearer ${await token(TENANT_A, ['responder'])}`)
      .send({ reason: 'x', until: futureIso(HOUR_MS) });
    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
  });

  it('acceptation : vuln d’un autre tenant invisible (404, pas de fuite d’existence)', async () => {
    const id = await vulnIdOf();
    const res = await srv()
      .post(`/v1/vulnerabilities/${id}/accept`)
      .set('Authorization', `Bearer ${await token(TENANT_B, ['responder'])}`)
      .send({ reason: 'tentative hors tenant', until: futureIso(ACCEPT_DAYS * DAY_MS) });
    expect(res.status).toBe(HttpStatus.NOT_FOUND);
  });

  it('acceptation EXPIRÉE : la vuln ré-entre dans le SLA', async () => {
    const id = await vulnIdOf();
    const admin = new Pool({
      host: process.env.PGHOST,
      port: Number(process.env.PGPORT) || undefined,
      database: process.env.PGDATABASE,
      user: process.env.PGADMINUSER || 'postgres',
      password: process.env.PGADMINPASSWORD,
    });
    // Échéance d'acceptation ET SLA dans le passé -> ré-entrée + dépassement.
    await admin.query(`UPDATE vulnerability SET state='accepted', accepted_until = now() - interval '1 day', sla_due = now() - interval '2 days' WHERE id = $1`, [id]);
    await admin.end();
    const sla = await srv().get('/v1/vulnerabilities/sla').set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    expect(sla.body.overdue).toBeGreaterThanOrEqual(1);
  });

  it('piste d’audit : un admin lit l’activité de son tenant (plus récent d’abord)', async () => {
    const res = await srv().get('/v1/audit').set('Authorization', `Bearer ${await token(TENANT_A, ['admin'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.length).toBeGreaterThanOrEqual(1);
    const actions = res.body.map((r: { action: string }) => r.action);
    expect(actions).toContain('risk_accept'); // tracé plus haut
    // Tri décroissant par date.
    const dates = res.body.map((r: { at: string }) => Date.parse(r.at));
    expect(dates).toEqual([...dates].sort((a: number, b: number) => b - a));
  });

  it('piste d’audit : filtre par action', async () => {
    const res = await srv().get('/v1/audit?action=risk_accept').set('Authorization', `Bearer ${await token(TENANT_A, ['admin'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.every((r: { action: string }) => r.action === 'risk_accept')).toBe(true);
  });

  it('piste d’audit : réservée au rôle admin (403 sinon)', async () => {
    const res = await srv().get('/v1/audit').set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    expect(res.status).toBe(HttpStatus.FORBIDDEN);
  });

  it('piste d’audit : isolée par tenant (B ne voit pas l’activité de A)', async () => {
    const res = await srv().get('/v1/audit').set('Authorization', `Bearer ${await token(TENANT_B, ['admin'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    // B peut avoir ses propres entrées, mais JAMAIS celles de A (ni l'acceptation
    // de A, ni son acteur) : la RLS cloisonne la piste d'audit.
    const actions = res.body.map((r: { action: string }) => r.action);
    expect(actions).not.toContain('risk_accept');
    const actorA = `u-${TENANT_A}`;
    expect(res.body.every((r: { actor: string }) => r.actor !== actorA)).toBe(true);
  });

  it('export CSV de la piste d’audit : en-tête RFC 4180, type et pièce jointe', async () => {
    const res = await srv().get('/v1/audit/export.csv').set('Authorization', `Bearer ${await token(TENANT_A, ['admin'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.headers['content-type']).toContain('text/csv');
    expect(res.headers['content-disposition']).toContain('piste-audit-vigie.csv');
    expect(res.text.startsWith('at,actor,action,target,detail\r\n')).toBe(true);
    expect(res.text).toContain('risk_accept');
  });

  it('export CSV de la piste d’audit : réservé au rôle admin (403 sinon)', async () => {
    const res = await srv().get('/v1/audit/export.csv').set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    expect(res.status).toBe(HttpStatus.FORBIDDEN);
  });

  it('remédiation : assigne, corrige, nourrit le MTTR, et isole par tenant', async () => {
    await ingestVuln();
    const id = await vulnIdOf();
    expect(id).toBeTruthy();

    const assign = await srv()
      .post(`/v1/vulnerabilities/${id}/assign`)
      .set('Authorization', `Bearer ${await token(TENANT_A, ['responder'])}`)
      .send({ assignee: 'op-sec-3' });
    expect(assign.status).toBe(HttpStatus.OK);
    expect(assign.body.assigned_to).toBe('op-sec-3');

    // Un autre tenant ne peut pas remédier la vuln de A (404, pas de fuite).
    const foreign = await srv()
      .post(`/v1/vulnerabilities/${id}/remediate`)
      .set('Authorization', `Bearer ${await token(TENANT_B, ['responder'])}`);
    expect(foreign.status).toBe(HttpStatus.NOT_FOUND);

    const rem = await srv()
      .post(`/v1/vulnerabilities/${id}/remediate`)
      .set('Authorization', `Bearer ${await token(TENANT_A, ['responder'])}`);
    expect(rem.status).toBe(HttpStatus.OK);
    expect(rem.body.remediated).toBe(true);

    const metrics = await srv()
      .get('/v1/vulnerabilities/remediation-metrics')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['analyst'])}`);
    expect(metrics.status).toBe(HttpStatus.OK);
    expect(metrics.body.remediated).toBeGreaterThanOrEqual(1);
    expect(metrics.body.mttr_minutes).not.toBeNull();
  });

  it('assignation de vuln : refuse un assigné vide (400)', async () => {
    await ingestVuln();
    const id = await vulnIdOf();
    const res = await srv()
      .post(`/v1/vulnerabilities/${id}/assign`)
      .set('Authorization', `Bearer ${await token(TENANT_A, ['responder'])}`)
      .send({ assignee: '  ' });
    expect(res.status).toBe(HttpStatus.BAD_REQUEST);
  });
});
