import { execFileSync } from 'node:child_process';
import { createHash, createHmac } from 'node:crypto';
import { createServer } from 'node:http';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { setupOidc, type OidcHarness } from './helpers/oidc-test';

const TENANT_A = 'a0a0a0a0-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const TENANT_B = 'b0b0b0b0-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const PLATFORM_TENANT = 'c0c0c0c0-cccc-4ccc-8ccc-cccccccccccc';
const KEY = 'cle-de-sceau-de-test';
const KEY_ID_LEN = 16; // longueur hex de l'empreinte de clé (key_id)
const MIN_REPORTS = 2;
const DER_SEQUENCE = 0x30;
const BATCH = resolve(__dirname, '../../../scripts/verify-archive-batch.sh');

describe('Export du coffre (tar.gz) vérifiable en lot', () => {
  let app: INestApplication;
  let oidc: OidcHarness;

  beforeAll(async () => {
    process.env.COMPLIANCE_SIGNING_KEY = KEY;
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
    await admin.query('TRUNCATE export_log RESTART IDENTITY'); // chaîne propre pour cette suite (table globale, hors cascade)
    await admin.query('TRUNCATE anchor_log RESTART IDENTITY'); // historique d'ancrage propre (table globale)
    await admin.query(`INSERT INTO tenant(id, slug, name) VALUES ($1,'exp-alpha','Alpha'),($2,'exp-beta','Beta')`, [TENANT_A, TENANT_B]);
    await admin.query(`INSERT INTO tenant_profile(tenant_id, is_manufacturer) VALUES ($1,true),($2,false)`, [TENANT_A, TENANT_B]);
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
  const token = (tenant: string, roles: string[]): Promise<string> => oidc.sign({ sub: 'op', tenant, roles });

  it('produit un tar.gz qui passe le runner de vérification en lot (openssl)', async () => {
    const res = await srv()
      .get('/v1/platform/compliance/archive-export')
      .set('Authorization', `Bearer ${await token(PLATFORM_TENANT, ['platform'])}`)
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.headers['content-type']).toContain('application/gzip');
    expect(res.headers['content-disposition']).toContain('vigie-archive-export-');

    // Décompresse et écrit l'archive, puis l'extrait avec tar système.
    const dir = mkdtempSync(join(tmpdir(), 'vigie-export-'));
    try {
      const gzPath = join(dir, 'export.tar.gz');
      writeFileSync(gzPath, res.body as Buffer);
      // Le gzip se décompresse (sanity) et contient bien un snapshot + des relevés.
      const listing = execFileSync('tar', ['-tzf', gzPath]).toString();
      expect(listing).toContain('snapshots/');
      expect(listing).toContain('reports/exp-alpha/releve.pdf');
      expect(listing).toContain('reports/exp-alpha/receipt.json');
      expect(listing).toContain('MANIFEST.json');
      expect(listing).toContain('MANIFEST.sha256');
      expect(listing).toContain('anchors.json'); // historique des ancrages inclus (couverture auditeur)
      expect(listing).toContain('VERIFY.md'); // fiche d'instructions auditeur
      expect(gunzipSync(res.body as Buffer).length).toBeGreaterThan(0);

      expect(listing).toContain('INDEX.json');
      const extract = join(dir, 'x');
      mkdirSync(extract);
      execFileSync('tar', ['-xzf', gzPath, '-C', extract]);
      // INTÉGRITÉ DU TRANSPORT : sha256sum -c doit passer sur l'arbre extrait.
      const sums = execFileSync('sha256sum', ['-c', '--quiet', 'MANIFEST.sha256'], { cwd: extract }).toString();
      expect(sums).toBe(''); // --quiet : aucune ligne = tous OK ; couvre aussi anchors.json

      // anchors.json : présent, intègre (ci-dessus) et JSON valide (tableau) —
      // base de verify-anchor-coverage.sh côté auditeur.
      const anchors = JSON.parse(readFileSync(join(extract, 'anchors.json'), 'utf8')) as unknown;
      expect(Array.isArray(anchors)).toBe(true);

      // VERIFY.md : fiche auditeur présente, intègre (sha256sum -c) et cite les 4 étapes.
      const guide = readFileSync(join(extract, 'VERIFY.md'), 'utf8');
      expect(guide).toContain('verify-archive-batch.sh');
      expect(guide).toContain('verify-anchor-coverage.sh');

      // INDEX scellé : sceau vérifiable + manifest_digest == sha256(MANIFEST.json).
      const index = JSON.parse(readFileSync(join(extract, 'INDEX.json'), 'utf8')) as {
        index_digest: string; seal: string; key_id: string; manifest_digest: string; tenants: string[]; has_snapshot: boolean;
      };
      expect(index.seal).toBe(createHmac('sha256', KEY).update(index.index_digest, 'utf8').digest('hex'));
      expect(index.key_id).toBe(createHash('sha256').update(KEY, 'utf8').digest('hex').slice(0, KEY_ID_LEN)); // versionnage de l'index
      const receipt = JSON.parse(readFileSync(join(extract, 'reports/exp-alpha/receipt.json'), 'utf8')) as { key_id: string };
      expect(receipt.key_id).toBe(createHash('sha256').update(KEY, 'utf8').digest('hex').slice(0, KEY_ID_LEN)); // versionnage du reçu
      const manifestSha = createHash('sha256').update(readFileSync(join(extract, 'MANIFEST.json'))).digest('hex');
      expect(index.manifest_digest).toBe(manifestSha);
      expect(index.tenants).toContain('exp-alpha');
      expect(index.has_snapshot).toBe(true);

      // RUNNER EN LOT (inclut désormais le pré-contrôle manifeste) : exit 0.
      const out = execFileSync('bash', [BATCH, extract, '--key', KEY]).toString();
      expect(out).toContain('Intégrité du transport : OK');
      expect(out).toContain('LOT VÉRIFIÉ');

      // PISTE D'AUDIT : l'export vient d'être journalisé (append-only).
      const hist = await srv()
        .get('/v1/platform/compliance/archive-export/history')
        .set('Authorization', `Bearer ${await token(PLATFORM_TENANT, ['platform'])}`);
      expect(hist.status).toBe(HttpStatus.OK);
      expect(Array.isArray(hist.body)).toBe(true);
      expect(hist.body.length).toBeGreaterThanOrEqual(1);
      const last = hist.body[0] as { actor: string; index_digest: string; reports: number };
      expect(last.actor).toBe('op'); // sub du jeton plateforme
      expect(last.index_digest).toBe(index.index_digest); // tracé == index de l'archive
      expect(last.reports).toBeGreaterThanOrEqual(MIN_REPORTS);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('vérifie le registre chaîné des exports et détecte une ligne injectée', async () => {
    // Un export a déjà été produit par le test précédent -> la chaîne est non vide.
    const ok = await srv()
      .get('/v1/platform/compliance/export-log/verify')
      .set('Authorization', `Bearer ${await token(PLATFORM_TENANT, ['platform'])}`);
    expect(ok.status).toBe(HttpStatus.OK);
    expect(ok.body.ok).toBe(true);
    expect(ok.body.total).toBeGreaterThanOrEqual(1);

    // Injection directe en base (hors recordExport) -> chaînage rompu, détecté.
    const admin = new Pool({
      host: process.env.PGHOST,
      port: Number(process.env.PGPORT) || undefined,
      database: process.env.PGDATABASE,
      user: process.env.PGADMINUSER || 'postgres',
      password: process.env.PGADMINPASSWORD,
    });
    await admin.query(
      `INSERT INTO export_log(actor, index_digest, reports, manifest_digest, prev_hash, entry_hash)
       VALUES ('pirate','faux',0,NULL,'inconnu','inconnu')`,
    );
    await admin.end();

    const broken = await srv()
      .get('/v1/platform/compliance/export-log/verify')
      .set('Authorization', `Bearer ${await token(PLATFORM_TENANT, ['platform'])}`);
    expect(broken.status).toBe(HttpStatus.OK);
    expect(broken.body.ok).toBe(false); // ligne hors chaîne détectée
    expect(broken.body.reason).toContain('chaînage rompu');
  });

  it('scelle et horodate la tête du registre chaîné (ancrage externe)', async () => {
    // Sceau : head_hash == dernier entry_hash, HMAC vérifiable.
    const chain = await srv()
      .get('/v1/platform/compliance/export-log/verify')
      .set('Authorization', `Bearer ${await token(PLATFORM_TENANT, ['platform'])}`);
    const res = await srv()
      .get('/v1/platform/compliance/export-log/head')
      .set('Authorization', `Bearer ${await token(PLATFORM_TENANT, ['platform'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.head_hash).not.toBeNull();
    expect(res.body.count).toBe(chain.body.total);
    expect(res.body.signed).toBe(true); // clé de sceau posée en beforeAll
    expect(res.body.seal).toBe(createHmac('sha256', KEY).update(res.body.head_hash, 'utf8').digest('hex'));
    expect(res.body.key_id).toBe(createHash('sha256').update(KEY, 'utf8').digest('hex').slice(0, KEY_ID_LEN)); // versionnage
    expect(res.body.timestamped).toBe(false); // pas de TSA ici

    // Avec une fausse TSA : la tête est horodatée (jeton RFC 3161 en base64).
    const tsa = createServer((req, r) => {
      r.writeHead(HttpStatus.OK, { 'Content-Type': 'application/timestamp-reply' });
      r.end(Buffer.from('3003020100', 'hex')); // SEQUENCE DER minimal
    });
    await new Promise<void>((done) => tsa.listen(0, '127.0.0.1', done));
    const { port } = tsa.address() as import('node:net').AddressInfo;
    process.env.COMPLIANCE_TSA_URL = `http://127.0.0.1:${port}/tsa`;
    try {
      const ts = await srv()
        .get('/v1/platform/compliance/export-log/head')
        .set('Authorization', `Bearer ${await token(PLATFORM_TENANT, ['platform'])}`);
      expect(ts.body.timestamped).toBe(true);
      const der = Buffer.from(ts.body.timestamp_token as string, 'base64');
      expect(der[0]).toBe(DER_SEQUENCE); // SEQUENCE DER
    } finally {
      delete process.env.COMPLIANCE_TSA_URL;
      await new Promise<void>((done) => tsa.close(() => done()));
    }
  });

  it('ancre la tête (scelle + horodate) et dégrade honnêtement sans coffre WORM', async () => {
    // Aucun coffre configuré dans cet environnement de test -> archived doit être
    // false et key null, SANS mentir : la tête reste scellée et valide.
    const res = await srv()
      .post('/v1/platform/compliance/export-log/anchor')
      .set('Authorization', `Bearer ${await token(PLATFORM_TENANT, ['platform'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.head_hash).not.toBeNull();
    expect(res.body.signed).toBe(true);
    expect(res.body.seal).toBe(createHmac('sha256', KEY).update(res.body.head_hash, 'utf8').digest('hex'));
    expect(res.body.archived).toBe(false); // coffre non configuré -> pas de faux succès
    expect(res.body.key).toBeNull();

    // L'événement d'ancrage (même non abouti) est tracé dans l'historique.
    const hist = await srv()
      .get('/v1/platform/compliance/export-log/anchors')
      .set('Authorization', `Bearer ${await token(PLATFORM_TENANT, ['platform'])}`);
    expect(hist.status).toBe(HttpStatus.OK);
    expect(Array.isArray(hist.body)).toBe(true);
    expect(hist.body.length).toBeGreaterThan(0);
    expect(hist.body[0].head_hash).toBe(res.body.head_hash);
    expect(hist.body[0].archived).toBe(false);
  });

  it('refuse l’ancrage sans le rôle plateforme (403)', async () => {
    const res = await srv()
      .post('/v1/platform/compliance/export-log/anchor')
      .set('Authorization', `Bearer ${await token(PLATFORM_TENANT, ['analyst'])}`);
    expect(res.status).toBe(HttpStatus.FORBIDDEN);
  });

  it('agrège la posture : chaîne intègre, tête scellée, mais ancrage WORM non abouti -> degraded', async () => {
    // Retire la ligne pirate injectée plus haut pour retrouver une chaîne intègre.
    const admin = new Pool({
      host: process.env.PGHOST,
      port: Number(process.env.PGPORT) || undefined,
      database: process.env.PGDATABASE,
      user: process.env.PGADMINUSER || 'postgres',
      password: process.env.PGADMINPASSWORD,
    });
    await admin.query(`DELETE FROM export_log WHERE actor='pirate' AND entry_hash='inconnu'`);
    await admin.end();

    const res = await srv()
      .get('/v1/platform/compliance/posture')
      .set('Authorization', `Bearer ${await token(PLATFORM_TENANT, ['platform'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.chain.ok).toBe(true); // registre de nouveau intègre
    expect(res.body.head.signed).toBe(true); // clé de sceau posée en beforeAll
    // Aucun coffre WORM dans ce test -> l'ancrage n'a jamais abouti : honnêtement degraded.
    expect(res.body.anchoring.fresh).toBe(false);
    expect(res.body.verdict).toBe('degraded');
    expect(res.body.findings.some((f: string) => f.includes('ancrage'))).toBe(true);
  });

  it('réserve la posture au rôle plateforme (403 sinon)', async () => {
    const res = await srv()
      .get('/v1/platform/compliance/posture')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['admin'])}`);
    expect(res.status).toBe(HttpStatus.FORBIDDEN);
  });

  it('santé opérationnelle : agrège les trois fronts en un verdict + constats', async () => {
    const res = await srv()
      .get('/v1/platform/health/posture')
      .set('Authorization', `Bearer ${await token(PLATFORM_TENANT, ['platform'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(['ok', 'degraded']).toContain(res.body.verdict);
    // Les trois fronts sont présents dans la vue agrégée.
    expect(res.body.fronts.anchoring).toBeDefined();
    expect(res.body.fronts.cti).toBeDefined();
    expect(res.body.fronts.sla).toBeDefined();
    expect(res.body.fronts.incidents).toBeDefined();
    expect(Array.isArray(res.body.findings)).toBe(true);
  });

  it('réserve la santé opérationnelle au rôle plateforme (403 sinon)', async () => {
    const res = await srv()
      .get('/v1/platform/health/posture')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['admin'])}`);
    expect(res.status).toBe(HttpStatus.FORBIDDEN);
  });

  it('sert un index scellé léger sans générer toute l’archive', async () => {
    const res = await srv()
      .get('/v1/platform/compliance/archive-export/index')
      .set('Authorization', `Bearer ${await token(PLATFORM_TENANT, ['platform'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.reports).toBeGreaterThanOrEqual(MIN_REPORTS); // deux tenants
    expect(res.body.tenants).toContain('exp-alpha');
    expect(res.body.has_snapshot).toBe(true);
    expect(res.body.manifest_digest).toBeNull(); // aperçu : archive non construite
    // Sceau vérifiable par un auditeur avec la clé.
    expect(res.body.seal).toBe(createHmac('sha256', KEY).update(res.body.index_digest, 'utf8').digest('hex'));
  });

  it('réserve l’export au rôle plateforme (403 sinon)', async () => {
    const res = await srv()
      .get('/v1/platform/compliance/archive-export')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['admin'])}`);
    expect(res.status).toBe(HttpStatus.FORBIDDEN);
    const idx = await srv()
      .get('/v1/platform/compliance/archive-export/index')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['admin'])}`);
    expect(idx.status).toBe(HttpStatus.FORBIDDEN);
    const hist = await srv()
      .get('/v1/platform/compliance/archive-export/history')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['admin'])}`);
    expect(hist.status).toBe(HttpStatus.FORBIDDEN);
    const vrf = await srv()
      .get('/v1/platform/compliance/export-log/verify')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['admin'])}`);
    expect(vrf.status).toBe(HttpStatus.FORBIDDEN);
    const head = await srv()
      .get('/v1/platform/compliance/export-log/head')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['admin'])}`);
    expect(head.status).toBe(HttpStatus.FORBIDDEN);
  });
});
