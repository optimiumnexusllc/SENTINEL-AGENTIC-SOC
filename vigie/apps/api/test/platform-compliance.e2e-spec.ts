import { createHmac } from 'node:crypto';
import { createServer } from 'node:http';
import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { setupOidc, type OidcHarness } from './helpers/oidc-test';
import { DbService } from '../src/db/db.service';

const TENANT_A = 'e1e1e1e1-eeee-4eee-8eee-eeeeeeeeeeee'; // déclaré : fabricant + essentielle
const TENANT_B = 'e2e2e2e2-eeee-4eee-8eee-eeeeeeeeeeee'; // non déclaré
const PLATFORM_TENANT = 'e0e0e0e0-eeee-4eee-8eee-eeeeeeeeeeee';
const APPLICABLE_A = 3; // cra-14 (fabricant) + nis2-23 (essentielle) + gdpr-33 (déclaré)
const MIN_TENANTS = 2;
const ISSUE_ALL_LOCK = 'platform-compliance-issue-all';
const SETTLE_MS = 80; // laisse le verrou de leadership se poser avant l'appel API

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

interface Row {
  id: string;
  declared: boolean;
  applicable_regimes: number;
  overdue: number | null;
  deadlines_available: boolean;
  last_issued_at: string | null;
  last_signed: boolean | null;
  last_timestamped: boolean | null;
  last_archived: boolean | null;
}

describe('Tableau de bord conformité du parc (plateforme)', () => {
  let app: INestApplication;
  let oidc: OidcHarness;

  beforeAll(async () => {
    process.env.COMPLIANCE_SIGNING_KEY = 'cle-de-sceau-de-test'; // OpenBao en prod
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
    await admin.query(`INSERT INTO tenant(id, slug, name) VALUES ($1,'parc-a','A'), ($2,'parc-b','B')`, [TENANT_A, TENANT_B]);
    await admin.query(
      `INSERT INTO tenant_profile(tenant_id, is_manufacturer, is_essential_entity, is_financial_entity)
       VALUES ($1, true, true, false)`,
      [TENANT_A],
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
    delete process.env.COMPLIANCE_SIGNING_KEY;
  });

  const srv = (): ReturnType<typeof request> => request(app.getHttpServer());
  const token = (roles: string[]): Promise<string> => oidc.sign({ sub: 'op', tenant: PLATFORM_TENANT, roles });
  const adminOf = (tenant: string): Promise<string> => oidc.sign({ sub: `u-${tenant}`, tenant, roles: ['admin'] });

  it('agrège profil, régimes applicables et échéances par tenant', async () => {
    const res = await srv().get('/v1/platform/compliance').set('Authorization', `Bearer ${await token(['platform'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.totals.tenants).toBeGreaterThanOrEqual(MIN_TENANTS);
    expect(res.body.totals.declared).toBe(1); // seul A est déclaré

    const rows: Row[] = res.body.tenants;
    const a = rows.find((r) => r.id === TENANT_A)!;
    const b = rows.find((r) => r.id === TENANT_B)!;
    expect(a.declared).toBe(true);
    expect(a.applicable_regimes).toBe(APPLICABLE_A);
    expect(b.declared).toBe(false);
    expect(b.applicable_regimes).toBe(0);

    // Sans incident ouvert, les échéances sont calculables (0) sans regtimer.
    expect(a.deadlines_available).toBe(true);
    expect(a.overdue).toBe(0);
    expect(res.body.totals.overdue).toBe(0);
  });

  it('expose la posture d’archivage par tenant (jamais émis -> null ; après émission -> renseigné)', async () => {
    // Avant toute émission : aucune posture.
    const before = await srv().get('/v1/platform/compliance').set('Authorization', `Bearer ${await token(['platform'])}`);
    const aBefore = (before.body.tenants as Row[]).find((r) => r.id === TENANT_A)!;
    expect(aBefore.last_issued_at).toBeNull();
    expect(aBefore.last_archived).toBeNull();
    expect(before.body.totals.issued).toBe(0);
    expect(before.body.totals.archived).toBe(0);

    // A émet un relevé (admin du tenant A).
    const issue = await srv().post('/v1/compliance/issue').set('Authorization', `Bearer ${await adminOf(TENANT_A)}`);
    expect(issue.status).toBe(HttpStatus.CREATED);

    // La vue plateforme reflète la dernière émission : scellée, non horodatée, non archivée.
    const after = await srv().get('/v1/platform/compliance').set('Authorization', `Bearer ${await token(['platform'])}`);
    const aAfter = (after.body.tenants as Row[]).find((r) => r.id === TENANT_A)!;
    expect(typeof aAfter.last_issued_at).toBe('string');
    expect(aAfter.last_signed).toBe(true); // clé de sceau posée
    expect(aAfter.last_timestamped).toBe(false); // pas de TSA
    expect(aAfter.last_archived).toBe(false); // pas de coffre S3
    expect(after.body.totals.issued).toBe(1);
    expect(after.body.totals.archived).toBe(0);
  });

  it('réserve la vue au rôle plateforme (403 sinon)', async () => {
    const res = await srv().get('/v1/platform/compliance').set('Authorization', `Bearer ${await token(['admin'])}`);
    expect(res.status).toBe(HttpStatus.FORBIDDEN);
  });

  it('émet en masse, sous leadership, les relevés non archivés (rapport par tenant)', async () => {
    const res = await srv().post('/v1/platform/compliance/issue-all').set('Authorization', `Bearer ${await token(['platform'])}`);
    expect(res.status).toBe(HttpStatus.CREATED);
    expect(res.body.ran).toBe(true);
    expect(typeof res.body.leader).toBe('string'); // réplique qui a exécuté
    expect(res.body.totals.candidates).toBeGreaterThanOrEqual(MIN_TENANTS);
    expect(res.body.totals.issued).toBeGreaterThanOrEqual(MIN_TENANTS);
    expect(res.body.totals.archived).toBe(0); // pas de coffre S3 configuré
    expect(res.body.totals.failed).toBe(0);
    const a = res.body.results.find((r: { tenant: string }) => r.tenant === TENANT_A);
    expect(a.issued).toBe(true);
    expect(a.error).toBeNull();
  });

  it('refuse (409) si le leadership est déjà détenu par une autre réplique', async () => {
    const db = new DbService(); // PGUSER/PGPASSWORD = vigie_app (posés en beforeAll)
    let release = (): void => undefined;
    const held = new Promise<void>((r) => {
      release = r;
    });
    // Détient le MÊME verrou que l'émission groupée, comme le ferait une autre réplique.
    const holding = db.withLeadership(ISSUE_ALL_LOCK, async () => {
      await held;
      return true;
    });
    await sleep(SETTLE_MS);

    const res = await srv().post('/v1/platform/compliance/issue-all').set('Authorization', `Bearer ${await token(['platform'])}`);
    expect(res.status).toBe(HttpStatus.CONFLICT); // 409 : déjà en cours

    release();
    await holding;
    await db.onModuleDestroy();
  });

  it('réserve l’émission groupée au rôle plateforme (403 sinon)', async () => {
    const res = await srv().post('/v1/platform/compliance/issue-all').set('Authorization', `Bearer ${await token(['admin'])}`);
    expect(res.status).toBe(HttpStatus.FORBIDDEN);
  });

  it('produit un instantané probant scellé de la posture d’archivage', async () => {
    // Après les tests précédents, des tenants ont émis sans archiver (pas de S3).
    const res = await srv()
      .get('/v1/platform/compliance/archival-snapshot')
      .set('Authorization', `Bearer ${await token(['platform'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.signed).toBe(true); // COMPLIANCE_SIGNING_KEY posée en beforeAll
    expect(res.body.timestamped).toBe(false); // pas de TSA configurée ici
    expect(res.body.archived).toBe(false); // pas de coffre S3 configuré ici
    // Sceau = HMAC de l'empreinte, vérifiable par un auditeur avec la clé.
    const expected = createHmac('sha256', 'cle-de-sceau-de-test').update(res.body.digest, 'utf8').digest('hex');
    expect(res.body.seal).toBe(expected);
    // Empreinte et sceau aussi en en-têtes (comme le relevé).
    expect(res.headers['x-content-digest']).toBe(res.body.digest);
    expect(res.headers['x-compliance-seal']).toBe(res.body.seal);
    // La liste des non-archivés contient A (émis, non archivé) ; métriques cohérentes.
    const ids = (res.body.snapshot.unarchived_tenants as Array<{ id: string }>).map((t) => t.id);
    expect(ids).toContain(TENANT_A);
    expect(res.body.snapshot.metrics.unarchived).toBeGreaterThanOrEqual(1);
  });

  it('horodate l’instantané quand une TSA est configurée (timestamped=true)', async () => {
    // Fausse TSA locale : accuse réception avec un corps DER factice.
    const tsa = createServer((req, res) => {
      res.writeHead(HttpStatus.OK, { 'Content-Type': 'application/timestamp-reply' });
      res.end(Buffer.from('3003020100', 'hex')); // SEQUENCE DER minimal
    });
    await new Promise<void>((r) => tsa.listen(0, '127.0.0.1', r));
    const { port } = tsa.address() as import('node:net').AddressInfo;
    process.env.COMPLIANCE_TSA_URL = `http://127.0.0.1:${port}/tsa`;
    try {
      const res = await srv()
        .get('/v1/platform/compliance/archival-snapshot')
        .set('Authorization', `Bearer ${await token(['platform'])}`);
      expect(res.status).toBe(HttpStatus.OK);
      expect(res.body.timestamped).toBe(true); // jeton obtenu de la fausse TSA
      expect(res.body.archived).toBe(false); // toujours pas de coffre S3
    } finally {
      delete process.env.COMPLIANCE_TSA_URL;
      await new Promise<void>((r) => tsa.close(() => r()));
    }
  });

  it('exporte la posture du parc en CSV (rôle plateforme)', async () => {
    const res = await srv().get('/v1/platform/compliance.csv').set('Authorization', `Bearer ${await token(['platform'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.headers['content-type']).toContain('text/csv');
    const text = res.text as string;
    expect(text.split('\r\n')[0]).toBe(
      'id,slug,name,declared,applicable_regimes,overdue,due_soon,deadlines_available,last_issued_at,last_signed,last_timestamped,last_archived',
    );
    expect(text).toContain(TENANT_A); // le tenant déclaré figure dans l'export
  });
});
