import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { createServer, type Server } from 'node:http';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { setupOidc, type OidcHarness } from './helpers/oidc-test';
import { verifyWebhook, WEBHOOK_SIGNATURE_HEADER } from '../src/notifications/webhook';

const TENANT_A = 'd1d1d1d1-dddd-4ddd-8ddd-dddddddddddd';
const TENANT_B = 'd2d2d2d2-dddd-4ddd-8ddd-dddddddddddd';
const LEVEL_S1 = 12;
const LEVEL_VULN = 10;
const PERFECT_SCORE = 100;
const MIN_SUMMARY_LINES = 3;
const BOTH_FRONTS = 2;
const CVSS = 9.1;

describe('Tableau de bord — agrégats tenant-scopés', () => {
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
    await admin.query(`INSERT INTO tenant(id, slug, name) VALUES ($1,'dash-a','A'), ($2,'dash-b','B')`, [TENANT_A, TENANT_B]);
    await admin.query(`INSERT INTO agent(agent_id, tenant_id) VALUES ('dash-a',$1)`, [TENANT_A]);
    await admin.end();

    process.env.PGUSER = 'vigie_app';
    process.env.PGPASSWORD = 'vigie';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.init();

    const ingest = `Bearer ${await oidc.sign({ sub: 'i', tenant: TENANT_A, roles: ['ingest'] })}`;
    await request(app.getHttpServer()).post('/v1/ingest/wazuh').set('Authorization', ingest)
      .send({ agent: { id: 'dash-a' }, rule: { id: '1', level: LEVEL_S1, description: 'ransomware', groups: ['ransomware'] } });
    await request(app.getHttpServer()).post('/v1/ingest/wazuh').set('Authorization', ingest)
      .send({ agent: { id: 'dash-a' }, rule: { id: '2', level: LEVEL_VULN, description: 'cve', groups: ['vulnerability-detector'] }, data: { vulnerability: { cve: 'CVE-2026-1', cvss3_score: CVSS } } });
  });

  afterAll(async () => {
    await app?.close();
  });

  it('agrège incidents, vulnérabilités et playbooks du tenant', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/dashboard/summary')
      .set('Authorization', `Bearer ${await oidc.sign({ sub: 'a', tenant: TENANT_A, roles: ['analyst'] })}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.incidents.total).toBeGreaterThanOrEqual(1);
    expect(res.body.incidents.by_severity.S1).toBeGreaterThanOrEqual(1);
    expect(res.body.vulnerabilities.total).toBeGreaterThanOrEqual(1);
    expect(res.body.playbooks.runs).toBeGreaterThanOrEqual(1);
    // L'incident rançongiciel crée une action à approuver (isolate_host).
    expect(res.body.playbooks.pending_approvals).toBeGreaterThanOrEqual(1);
    // Posture présente : données fraîches -> aucun dépassement -> verdict ok.
    expect(res.body.posture.verdict).toBe('ok');
    expect(res.body.posture.sla_overdue).toBe(0);
    expect(res.body.posture.incidents_overdue).toBe(0);
  });

  it('posture dégradée quand un SLA de remédiation ou d’acquittement est dépassé', async () => {
    const admin = new Pool({
      host: process.env.PGHOST,
      port: Number(process.env.PGPORT) || undefined,
      database: process.env.PGDATABASE,
      user: process.env.PGADMINUSER || 'postgres',
      password: process.env.PGADMINPASSWORD,
    });
    // Antidate le SLA d'une vuln et l'échéance d'acquittement d'un incident de A.
    await admin.query(`UPDATE vulnerability SET state='open', sla_due = now() - interval '2 days' WHERE tenant_id = $1`, [TENANT_A]);
    await admin.query(`UPDATE incident SET status='open', acknowledged_at = NULL, ack_due = now() - interval '1 hour' WHERE tenant_id = $1`, [TENANT_A]);
    await admin.end();

    const res = await request(app.getHttpServer())
      .get('/v1/dashboard/summary')
      .set('Authorization', `Bearer ${await oidc.sign({ sub: 'a', tenant: TENANT_A, roles: ['analyst'] })}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.posture.verdict).toBe('degraded');
    expect(res.body.posture.sla_overdue).toBeGreaterThanOrEqual(1);
    expect(res.body.posture.incidents_overdue).toBeGreaterThanOrEqual(1);
    expect(res.body.posture.findings.length).toBeGreaterThanOrEqual(BOTH_FRONTS);
  });

  it('expose la worklist « à traiter » : éléments en dépassement, triés et datés', async () => {
    // L'état antidaté du test précédent persiste (vulns + incident de A en dépassement).
    const res = await request(app.getHttpServer())
      .get('/v1/dashboard/worklist')
      .set('Authorization', `Bearer ${await oidc.sign({ sub: 'a', tenant: TENANT_A, roles: ['analyst'] })}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.vulnerabilities.length).toBeGreaterThanOrEqual(1);
    expect(res.body.incidents.length).toBeGreaterThanOrEqual(1);
    expect(res.body.vulnerabilities[0].overdue_seconds).toBeGreaterThan(0);
    expect(res.body.incidents[0].overdue_seconds).toBeGreaterThan(0);
    // Tri décroissant par retard sur les vulnérabilités.
    const secs: number[] = res.body.vulnerabilities.map((v: { overdue_seconds: number }) => v.overdue_seconds);
    const sorted = [...secs].sort((a, b) => b - a);
    expect(secs).toEqual(sorted);
  });

  it('scorecard : note dégradée avec constats quand A est en dépassement', async () => {
    // L'état antidaté du test « posture dégradée » persiste pour A.
    const res = await request(app.getHttpServer())
      .get('/v1/dashboard/scorecard')
      .set('Authorization', `Bearer ${await oidc.sign({ sub: 'a', tenant: TENANT_A, roles: ['analyst'] })}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(['A', 'B', 'C', 'D', 'F']).toContain(res.body.grade);
    expect(res.body.score).toBeLessThan(PERFECT_SCORE);
    expect(res.body.grade).not.toBe('A');
    expect(res.body.findings.length).toBeGreaterThanOrEqual(1);
    expect(res.body.vulnerabilities.sla_overdue).toBeGreaterThanOrEqual(1);
  });

  it('rapport exécutif : document consolidé avec synthèse pour A', async () => {
    const res = await request(app.getHttpServer())
      .get('/v1/dashboard/report')
      .set('Authorization', `Bearer ${await oidc.sign({ sub: 'a', tenant: TENANT_A, roles: ['analyst'] })}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.title).toContain(TENANT_A);
    expect(['A', 'B', 'C', 'D', 'F']).toContain(res.body.grade);
    expect(res.body.summary.length).toBeGreaterThanOrEqual(MIN_SUMMARY_LINES);
    expect(res.body.vulnerabilities.sla_overdue).toBeGreaterThanOrEqual(1);
    expect(res.body.posture.verdict).toBe('degraded');
  });

  it('notifications : scan idempotent, acquittement, et isolation tenant', async () => {
    // A est en état dégradé (test précédent) -> le scan produit des notifications.
    const tokenA = `Bearer ${await oidc.sign({ sub: 'a', tenant: TENANT_A, roles: ['responder'] })}`;
    const scan1 = await request(app.getHttpServer()).post('/v1/notifications/scan').set('Authorization', tokenA);
    expect(scan1.status).toBe(HttpStatus.OK);
    expect(scan1.body.created).toBeGreaterThanOrEqual(1);
    // Re-scan : idempotent, aucune nouvelle notification (dédup par kind).
    const scan2 = await request(app.getHttpServer()).post('/v1/notifications/scan').set('Authorization', tokenA);
    expect(scan2.body.created).toBe(0);

    const open = await request(app.getHttpServer()).get('/v1/notifications?open=1').set('Authorization', tokenA);
    expect(open.status).toBe(HttpStatus.OK);
    const count = open.body.length;
    expect(count).toBeGreaterThanOrEqual(1);

    // Acquittement d'une notification -> la liste ouverte décroît.
    const ack = await request(app.getHttpServer())
      .post(`/v1/notifications/${open.body[0].id}/ack`)
      .set('Authorization', tokenA);
    expect(ack.status).toBe(HttpStatus.OK);
    const open2 = await request(app.getHttpServer()).get('/v1/notifications?open=1').set('Authorization', tokenA);
    expect(open2.body.length).toBe(count - 1);

    // Isolation : B ne voit aucune notification de A et son scan ne crée rien.
    const tokenB = `Bearer ${await oidc.sign({ sub: 'b', tenant: TENANT_B, roles: ['responder'] })}`;
    const listB = await request(app.getHttpServer()).get('/v1/notifications').set('Authorization', tokenB);
    expect(listB.body).toHaveLength(0);
    const scanB = await request(app.getHttpServer()).post('/v1/notifications/scan').set('Authorization', tokenB);
    expect(scanB.body.created).toBe(0);
  });

  it('dispatcher webhook : livraison signée, marquage livré, idempotence et isolation', async () => {
    const WEBHOOK_SECRET = 'un-secret-webhook-suffisamment-long';
    const received: { body: string; signature: string | undefined }[] = [];
    const server: Server = createServer((rq, rs) => {
      const chunks: Buffer[] = [];
      rq.on('data', (ch: Buffer) => chunks.push(ch));
      rq.on('end', () => {
        received.push({
          body: Buffer.concat(chunks).toString('utf8'),
          signature: rq.headers[WEBHOOK_SIGNATURE_HEADER.toLowerCase()] as string | undefined,
        });
        rs.writeHead(HttpStatus.NO_CONTENT);
        rs.end();
      });
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    const port = typeof addr === 'object' && addr !== null ? addr.port : 0;
    const tokenA = `Bearer ${await oidc.sign({ sub: 'a', tenant: TENANT_A, roles: ['responder'] })}`;

    try {
      // L'URL loopback http est acceptée ; une URL non-loopback non-https est refusée.
      const bad = await request(app.getHttpServer())
        .put('/v1/notifications/webhook')
        .set('Authorization', tokenA)
        .send({ url: 'http://evil.example/x', secret: WEBHOOK_SECRET });
      expect(bad.status).toBe(HttpStatus.BAD_REQUEST);

      const set = await request(app.getHttpServer())
        .put('/v1/notifications/webhook')
        .set('Authorization', tokenA)
        .send({ url: `http://127.0.0.1:${port}/hook`, secret: WEBHOOK_SECRET });
      expect(set.status).toBe(HttpStatus.OK);

      // Le secret n'est jamais renvoyé ; seul l'état de configuration l'est.
      const cfg = await request(app.getHttpServer()).get('/v1/notifications/webhook').set('Authorization', tokenA);
      expect(cfg.body.configured).toBe(true);
      expect(JSON.stringify(cfg.body)).not.toContain(WEBHOOK_SECRET);

      await request(app.getHttpServer()).post('/v1/notifications/scan').set('Authorization', tokenA);
      const disp = await request(app.getHttpServer()).post('/v1/notifications/dispatch').set('Authorization', tokenA);
      expect(disp.status).toBe(HttpStatus.OK);
      expect(disp.body.delivered).toBeGreaterThanOrEqual(1);
      expect(received.length).toBe(1);

      // La signature reçue est valide pour le corps reçu.
      const got = received[0];
      expect(got.signature).toBeDefined();
      expect(verifyWebhook(WEBHOOK_SECRET, got.body, got.signature as string)).toBe(true);

      // Re-dispatch : idempotent, rien de nouveau à livrer.
      const disp2 = await request(app.getHttpServer()).post('/v1/notifications/dispatch').set('Authorization', tokenA);
      expect(disp2.body.delivered).toBe(0);
      expect(received.length).toBe(1);

      // Isolation : B n'a pas de webhook -> dispatch sauté (skipped), rien reçu.
      const tokenB = `Bearer ${await oidc.sign({ sub: 'b', tenant: TENANT_B, roles: ['responder'] })}`;
      const dispB = await request(app.getHttpServer()).post('/v1/notifications/dispatch').set('Authorization', tokenB);
      expect(dispB.body.skipped).toBe(true);
      expect(received.length).toBe(1);

      // Journal : la tentative réussie est tracée (ok=true), sans fuite de secret.
      const jrnl = await request(app.getHttpServer()).get('/v1/notifications/deliveries').set('Authorization', tokenA);
      expect(jrnl.status).toBe(HttpStatus.OK);
      expect(jrnl.body.length).toBeGreaterThanOrEqual(1);
      expect(jrnl.body[0].ok).toBe(true);
      expect(JSON.stringify(jrnl.body)).not.toContain(WEBHOOK_SECRET);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('dispatcher webhook : échec 5xx -> journal ok=false, backoff, puis ré-essai manuel livre', async () => {
    const WEBHOOK_SECRET = 'un-autre-secret-webhook-assez-long';
    let hits = 0;
    let failing = true; // l'endpoint tombe en panne puis est « réparé » avant le retry
    const server: Server = createServer((_rq, rs) => {
      hits += 1;
      rs.writeHead(failing ? HttpStatus.INTERNAL_SERVER_ERROR : HttpStatus.NO_CONTENT);
      rs.end();
    });
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const addr = server.address();
    const port = typeof addr === 'object' && addr !== null ? addr.port : 0;
    const tokenA = `Bearer ${await oidc.sign({ sub: 'a', tenant: TENANT_A, roles: ['responder'] })}`;

    // Sème une notification ouverte et NON livrée, indépendante de l'état des
    // autres tests (kind dédié pour ne pas heurter l'index unique partiel).
    const admin = new Pool({
      host: process.env.PGHOST,
      port: Number(process.env.PGPORT) || undefined,
      database: process.env.PGDATABASE,
      user: process.env.PGADMINUSER || 'postgres',
      password: process.env.PGADMINPASSWORD,
    });
    await admin.query(
      `INSERT INTO notification(tenant_id, kind, severity, subject) VALUES ($1, 'test_backoff', 'high', 'Backoff')`,
      [TENANT_A],
    );
    await admin.end();

    try {
      await request(app.getHttpServer())
        .put('/v1/notifications/webhook')
        .set('Authorization', tokenA)
        .send({ url: `http://127.0.0.1:${port}/hook`, secret: WEBHOOK_SECRET });

      // Première tentative : le serveur renvoie 500 -> échec honnête (rien livré).
      const disp = await request(app.getHttpServer()).post('/v1/notifications/dispatch').set('Authorization', tokenA);
      expect(disp.body.delivered).toBe(0);
      expect(disp.body.failed).toBeGreaterThanOrEqual(1);
      expect(hits).toBe(1);

      // Journal : l'échec est tracé (ok=false, statut 500).
      const INTERNAL_ERROR = 500;
      const jrnl = await request(app.getHttpServer()).get('/v1/notifications/deliveries').set('Authorization', tokenA);
      expect(jrnl.body[0].ok).toBe(false);
      expect(jrnl.body[0].http_status).toBe(INTERNAL_ERROR);

      // Backoff : un re-dispatch immédiat ne re-sollicite PAS l'endpoint (rien n'est dû).
      const disp2 = await request(app.getHttpServer()).post('/v1/notifications/dispatch').set('Authorization', tokenA);
      expect(disp2.body.delivered).toBe(0);
      expect(disp2.body.failed).toBe(0);
      expect(hits).toBe(1);

      // L'endpoint est réparé ; le ré-essai MANUEL ré-arme le backoff et livre.
      const HITS_AFTER_RETRY = 2;
      failing = false;
      const retry = await request(app.getHttpServer()).post('/v1/notifications/deliveries/retry').set('Authorization', tokenA);
      expect(retry.status).toBe(HttpStatus.OK);
      expect(retry.body.rearmed).toBeGreaterThanOrEqual(1);
      expect(retry.body.delivered).toBeGreaterThanOrEqual(1);
      expect(hits).toBe(HITS_AFTER_RETRY); // l'endpoint a bien été re-sollicité cette fois

      // L'action est auditée (webhook_delivery_retry) et cloisonnée au tenant A.
      const auditPool = new Pool({
        host: process.env.PGHOST,
        port: Number(process.env.PGPORT) || undefined,
        database: process.env.PGDATABASE,
        user: process.env.PGADMINUSER || 'postgres',
        password: process.env.PGADMINPASSWORD,
      });
      const au = await auditPool.query(
        `SELECT tenant_id FROM audit_log WHERE action = 'webhook_delivery_retry'`,
      );
      await auditPool.end();
      expect(au.rowCount).toBeGreaterThanOrEqual(1);
      expect(au.rows[0].tenant_id).toBe(TENANT_A);
    } finally {
      await new Promise<void>((resolve) => server.close(() => resolve()));
    }
  });

  it('scan plateforme : réservé au rôle platform, balaie tous les tenants actifs', async () => {
    // Sans le rôle platform -> 403.
    const forbidden = await request(app.getHttpServer())
      .post('/v1/notifications/scan-all')
      .set('Authorization', `Bearer ${await oidc.sign({ sub: 'a', tenant: TENANT_A, roles: ['responder'] })}`);
    expect(forbidden.status).toBe(HttpStatus.FORBIDDEN);

    const res = await request(app.getHttpServer())
      .post('/v1/notifications/scan-all')
      .set('Authorization', `Bearer ${await oidc.sign({ sub: 'ops', tenant: TENANT_A, roles: ['platform'] })}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.tenants).toBeGreaterThanOrEqual(BOTH_FRONTS);
    expect(Array.isArray(res.body.per_tenant)).toBe(true);
    expect(typeof res.body.created).toBe('number');
  });

  it('isole les agrégats : le tenant B ne voit rien', async () => {
    const token = `Bearer ${await oidc.sign({ sub: 'b', tenant: TENANT_B, roles: ['analyst'] })}`;
    const res = await request(app.getHttpServer())
      .get('/v1/dashboard/summary')
      .set('Authorization', token);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.incidents.total).toBe(0);
    expect(res.body.vulnerabilities.total).toBe(0);
    expect(res.body.playbooks.runs).toBe(0);
    expect(res.body.playbooks.pending_approvals).toBe(0);
    // La worklist de B est vide (isolation tenant).
    const work = await request(app.getHttpServer())
      .get('/v1/dashboard/worklist')
      .set('Authorization', token);
    expect(work.status).toBe(HttpStatus.OK);
    expect(work.body.vulnerabilities).toHaveLength(0);
    expect(work.body.incidents).toHaveLength(0);
    // La scorecard de B est parfaite (aucune donnée -> note A, score 100).
    const sc = await request(app.getHttpServer())
      .get('/v1/dashboard/scorecard')
      .set('Authorization', token);
    expect(sc.status).toBe(HttpStatus.OK);
    expect(sc.body.grade).toBe('A');
    expect(sc.body.score).toBe(PERFECT_SCORE);
  });
});
