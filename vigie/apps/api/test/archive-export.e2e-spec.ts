import { execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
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
      expect(gunzipSync(res.body as Buffer).length).toBeGreaterThan(0);

      const extract = join(dir, 'x');
      mkdirSync(extract);
      execFileSync('tar', ['-xzf', gzPath, '-C', extract]);
      // INTÉGRITÉ DU TRANSPORT : sha256sum -c doit passer sur l'arbre extrait.
      const sums = execFileSync('sha256sum', ['-c', '--quiet', 'MANIFEST.sha256'], { cwd: extract }).toString();
      expect(sums).toBe(''); // --quiet : aucune ligne = tous OK
      // RUNNER EN LOT (inclut désormais le pré-contrôle manifeste) : exit 0.
      const out = execFileSync('bash', [BATCH, extract, '--key', KEY]).toString();
      expect(out).toContain('Intégrité du transport : OK');
      expect(out).toContain('LOT VÉRIFIÉ');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('réserve l’export au rôle plateforme (403 sinon)', async () => {
    const res = await srv()
      .get('/v1/platform/compliance/archive-export')
      .set('Authorization', `Bearer ${await token(TENANT_A, ['admin'])}`);
    expect(res.status).toBe(HttpStatus.FORBIDDEN);
  });
});
