import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { setupOidc, type OidcHarness } from './helpers/oidc-test';

const TENANT_A = 'e1e1e1e1-eeee-4eee-8eee-eeeeeeeeeeee'; // déclaré : fabricant + essentielle
const TENANT_B = 'e2e2e2e2-eeee-4eee-8eee-eeeeeeeeeeee'; // non déclaré
const PLATFORM_TENANT = 'e0e0e0e0-eeee-4eee-8eee-eeeeeeeeeeee';
const APPLICABLE_A = 3; // cra-14 (fabricant) + nis2-23 (essentielle) + gdpr-33 (déclaré)
const MIN_TENANTS = 2;

interface Row {
  id: string;
  declared: boolean;
  applicable_regimes: number;
  overdue: number | null;
  deadlines_available: boolean;
}

describe('Tableau de bord conformité du parc (plateforme)', () => {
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
  });

  const srv = (): ReturnType<typeof request> => request(app.getHttpServer());
  const token = (roles: string[]): Promise<string> => oidc.sign({ sub: 'op', tenant: PLATFORM_TENANT, roles });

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

  it('réserve la vue au rôle plateforme (403 sinon)', async () => {
    const res = await srv().get('/v1/platform/compliance').set('Authorization', `Bearer ${await token(['admin'])}`);
    expect(res.status).toBe(HttpStatus.FORBIDDEN);
  });

  it('exporte la posture du parc en CSV (rôle plateforme)', async () => {
    const res = await srv().get('/v1/platform/compliance.csv').set('Authorization', `Bearer ${await token(['platform'])}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.headers['content-type']).toContain('text/csv');
    const text = res.text as string;
    expect(text.split('\r\n')[0]).toBe('id,slug,name,declared,applicable_regimes,overdue,due_soon,deadlines_available');
    expect(text).toContain(TENANT_A); // le tenant déclaré figure dans l'export
  });
});
