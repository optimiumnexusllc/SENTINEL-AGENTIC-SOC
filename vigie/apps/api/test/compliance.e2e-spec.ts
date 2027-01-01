import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { setupOidc, type OidcHarness } from './helpers/oidc-test';

const TENANT_DECL = 'd1d1d1d1-dddd-4ddd-8ddd-dddddddddddd'; // fabricant + entité essentielle
const TENANT_BARE = 'd2d2d2d2-dddd-4ddd-8ddd-dddddddddddd'; // non déclaré
const SHA256_HEX_LEN = 64;

interface Regime {
  id: string;
  applicable: boolean;
}

describe('Matrice de conformité in-produit (dérivée du profil déclaré)', () => {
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
    await admin.query(`INSERT INTO tenant(id, slug, name) VALUES ($1,'cmpl-a','A'), ($2,'cmpl-b','B')`, [TENANT_DECL, TENANT_BARE]);
    await admin.query(
      `INSERT INTO tenant_profile(tenant_id, is_manufacturer, is_essential_entity, is_financial_entity)
       VALUES ($1, true, true, false)`,
      [TENANT_DECL],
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

  const srv = (): ReturnType<typeof request> => request(app.getHttpServer());
  const token = (tenant: string, roles: string[]): Promise<string> => oidc.sign({ sub: `u-${tenant}`, tenant, roles });
  const byId = (regimes: Regime[]): Record<string, boolean> =>
    Object.fromEntries(regimes.map((r) => [r.id, r.applicable]));

  it('dérive les régimes applicables du profil déclaré (fabricant + essentielle)', async () => {
    const res = await srv().get('/v1/compliance/matrix').set('Authorization', `Bearer ${await token(TENANT_DECL, ['admin'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.declared).toBe(true);
    const applic = byId(res.body.regimes);
    expect(applic['cra-14']).toBe(true); // fabricant
    expect(applic['nis2-23']).toBe(true); // entité essentielle
    expect(applic['dora-19']).toBe(false); // pas entité financière
    expect(applic['gdpr-33']).toBe(true); // profil déclaré
    // échéances citées présentes (non inventées)
    const cra = res.body.regimes.find((r: { id: string }) => r.id === 'cra-14');
    expect(cra.url).toContain('eli/reg/2024/2847');
    expect(cra.deadlines.map((d: { within: string }) => d.within)).toContain('≤ 24 h');
  });

  it('ne présume aucun régime de profil applicable tant que non déclaré', async () => {
    const res = await srv().get('/v1/compliance/matrix').set('Authorization', `Bearer ${await token(TENANT_BARE, ['admin'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.declared).toBe(false);
    const applic = byId(res.body.regimes);
    expect(applic['cra-14']).toBe(false);
    expect(applic['nis2-23']).toBe(false);
    expect(applic['gdpr-33']).toBe(false);
  });

  it('réserve la lecture au rôle admin ou plateforme (403 sinon)', async () => {
    const res = await srv().get('/v1/compliance/matrix').set('Authorization', `Bearer ${await token(TENANT_DECL, ['analyst'])}`);
    expect(res.status).toBe(HttpStatus.FORBIDDEN);
  });

  it('expose la couverture des mesures NIS2 art. 21.2 (10 mesures, résumé cohérent)', async () => {
    const EXPECTED_MEASURES = 10;
    const res = await srv().get('/v1/compliance/nis2-measures').set('Authorization', `Bearer ${await token(TENANT_DECL, ['admin'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.framework).toBe('NIS2');
    expect(res.body.measures).toHaveLength(EXPECTED_MEASURES);
    expect(res.body.url).toContain('eli/dir/2022/2555');
    const total = res.body.summary.covered + res.body.summary.partial + res.body.summary.out_of_scope;
    expect(total).toBe(EXPECTED_MEASURES);
    expect(res.body.summary.total).toBe(EXPECTED_MEASURES);
  });

  it('réserve la couverture NIS2 au rôle admin ou plateforme (403 sinon)', async () => {
    const res = await srv().get('/v1/compliance/nis2-measures').set('Authorization', `Bearer ${await token(TENANT_DECL, ['analyst'])}`);
    expect(res.status).toBe(HttpStatus.FORBIDDEN);
  });

  it('expose la couverture DORA (chap. II) avec la détection (art. 10) couverte, citée EUR-Lex', async () => {
    const res = await srv().get('/v1/compliance/dora-measures').set('Authorization', `Bearer ${await token(TENANT_DECL, ['admin'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.framework).toBe('DORA');
    expect(res.body.url).toContain('eli/reg/2022/2554');
    const total = res.body.summary.covered + res.body.summary.partial + res.body.summary.out_of_scope;
    expect(total).toBe(res.body.summary.total);
    const detection = res.body.measures.find((m: { ref: string }) => m.ref === 'art. 10');
    expect(detection.status).toBe('covered');
  });

  it('réserve la couverture DORA au rôle admin ou plateforme (403 sinon)', async () => {
    const res = await srv().get('/v1/compliance/dora-measures').set('Authorization', `Bearer ${await token(TENANT_DECL, ['analyst'])}`);
    expect(res.status).toBe(HttpStatus.FORBIDDEN);
  });

  it('expose la couverture CRA (Annexe I, exigences essentielles) citée EUR-Lex', async () => {
    const res = await srv().get('/v1/compliance/cra-measures').set('Authorization', `Bearer ${await token(TENANT_DECL, ['admin'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.framework).toBe('CRA');
    expect(res.body.url).toContain('eli/reg/2024/2847');
    const total = res.body.summary.covered + res.body.summary.partial + res.body.summary.out_of_scope;
    expect(total).toBe(res.body.summary.total);
  });

  it('expose la synthèse multi-cadres (NIS2 + DORA + CRA) : total consolidé et priorités', async () => {
    const THREE_FRAMEWORKS = 3;
    const res = await srv().get('/v1/compliance/frameworks-summary').set('Authorization', `Bearer ${await token(TENANT_DECL, ['admin'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.frameworks).toHaveLength(THREE_FRAMEWORKS);
    const sum = res.body.overall;
    expect(sum.covered + sum.partial + sum.out_of_scope).toBe(sum.total);
    expect(res.body.priorities).toHaveLength(sum.partial);
  });

  it('réserve la synthèse multi-cadres au rôle admin ou plateforme (403 sinon)', async () => {
    const res = await srv().get('/v1/compliance/frameworks-summary').set('Authorization', `Bearer ${await token(TENANT_DECL, ['analyst'])}`);
    expect(res.status).toBe(HttpStatus.FORBIDDEN);
  });

  it('exporte un relevé PDF valide du tenant', async () => {
    const res = await srv()
      .get('/v1/compliance/report.pdf')
      .set('Authorization', `Bearer ${await token(TENANT_DECL, ['admin'])}`)
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.headers['content-type']).toContain('application/pdf');
    const body = res.body as Buffer;
    expect(body.subarray(0, '%PDF-'.length).toString('latin1')).toBe('%PDF-');
    expect(body.toString('latin1')).toContain('Releve de conformite');
    // Le relevé est scellé : empreinte en en-tête et dans le document.
    expect(res.headers['x-content-digest']).toContain('sha256:');
    expect(body.toString('latin1')).toContain('Empreinte'); // ligne de scellement (parenthèses échappées dans le flux)
  });

  it('expose un sceau vérifiable, cohérent avec l’en-tête du PDF', async () => {
    const auth = `Bearer ${await token(TENANT_DECL, ['admin'])}`;
    const sealRes = await srv().get('/v1/compliance/seal').set('Authorization', auth);
    expect(sealRes.status).toBe(HttpStatus.OK);
    expect(sealRes.body.signed).toBe(true); // COMPLIANCE_SIGNING_KEY posé dans ce test
    expect(sealRes.body.digest).toHaveLength(SHA256_HEX_LEN);

    const pdfRes = await srv()
      .get('/v1/compliance/report.pdf')
      .set('Authorization', auth)
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(pdfRes.headers['x-content-digest']).toBe(`sha256:${sealRes.body.digest}`);
  });

  it('fournit une requête d’horodatage RFC 3161 (DER)', async () => {
    const DER_SEQUENCE = 0x30;
    const res = await srv()
      .get('/v1/compliance/report.tsq')
      .set('Authorization', `Bearer ${await token(TENANT_DECL, ['admin'])}`)
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.headers['content-type']).toContain('application/timestamp-query');
    expect((res.body as Buffer)[0]).toBe(DER_SEQUENCE); // DER : SEQUENCE
  });

  it('émet un relevé et l’inscrit au registre d’émissions (append-only, tenant-scopé)', async () => {
    const auth = `Bearer ${await token(TENANT_DECL, ['admin'])}`;

    // Sceau courant, pour comparer l'empreinte inscrite.
    const sealRes = await srv().get('/v1/compliance/seal').set('Authorization', auth);
    expect(sealRes.status).toBe(HttpStatus.OK);

    const issueRes = await srv().post('/v1/compliance/issue').set('Authorization', auth);
    expect(issueRes.status).toBe(HttpStatus.CREATED);
    expect(issueRes.body.actor).toBe(`u-${TENANT_DECL}`); // acteur = identité, jamais le corps
    expect(issueRes.body.digest).toBe(sealRes.body.digest); // même empreinte que le sceau
    expect(issueRes.body.signed).toBe(true); // clé de sceau posée dans ce test
    expect(issueRes.body.timestamped).toBe(false); // pas de TSA configurée ici
    expect(issueRes.body.archived).toBe(false); // pas de coffre S3 configuré ici
    expect(typeof issueRes.body.at).toBe('string');

    const listRes = await srv().get('/v1/compliance/issuances').set('Authorization', auth);
    expect(listRes.status).toBe(HttpStatus.OK);
    expect(Array.isArray(listRes.body)).toBe(true);
    const found = listRes.body.find((r: { id: string }) => r.id === issueRes.body.id);
    expect(found).toBeDefined();
    expect(found.digest).toBe(sealRes.body.digest);
  });

  it('n’expose pas les émissions d’un autre tenant (isolation RLS)', async () => {
    const authA = `Bearer ${await token(TENANT_DECL, ['admin'])}`;
    const authB = `Bearer ${await token(TENANT_BARE, ['admin'])}`;
    await srv().post('/v1/compliance/issue').set('Authorization', authA);

    const listB = await srv().get('/v1/compliance/issuances').set('Authorization', authB);
    expect(listB.status).toBe(HttpStatus.OK);
    const leaked = listB.body.filter((r: { actor: string }) => r.actor === `u-${TENANT_DECL}`);
    expect(leaked).toHaveLength(0); // aucune ligne du tenant A visible pour B
  });

  it('réserve l’émission au rôle admin ou plateforme (403 sinon)', async () => {
    const res = await srv().post('/v1/compliance/issue').set('Authorization', `Bearer ${await token(TENANT_DECL, ['analyst'])}`);
    expect(res.status).toBe(HttpStatus.FORBIDDEN);
  });
});
