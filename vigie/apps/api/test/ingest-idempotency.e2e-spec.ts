import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { setupOidc, type OidcHarness } from './helpers/oidc-test';

const TENANT_A = 'c1c1c1c1-cccc-4ccc-8ccc-cccccccccccc';
const LEVEL_INCIDENT = 12;
const LEVEL_VULN = 10;
const CVSS = 7.5;

// Alerte vulnérabilité stable (pas de champ volatil) pour tester le hachage.
const VULN_ALERT = {
  agent: { id: 'idem-a' },
  rule: { id: '100', level: LEVEL_VULN, description: 'cve', groups: ['vulnerability-detector'] },
  data: { vulnerability: { cve: 'CVE-2026-9999', cvss3_score: CVSS } },
};

describe('Ingestion durable — idempotence (au-moins-une-fois => exactement-une-fois)', () => {
  let app: INestApplication;
  let oidc: OidcHarness;
  let adminPool: Pool;

  beforeAll(async () => {
    oidc = await setupOidc();
    adminPool = new Pool({
      host: process.env.PGHOST,
      port: Number(process.env.PGPORT) || undefined,
      database: process.env.PGDATABASE,
      user: process.env.PGADMINUSER || 'postgres',
      password: process.env.PGADMINPASSWORD,
    });
    await adminPool.query(`ALTER ROLE vigie_app WITH LOGIN PASSWORD 'vigie'`);
    await adminPool.query('TRUNCATE tenant RESTART IDENTITY CASCADE');
    await adminPool.query(`INSERT INTO tenant(id, slug, name) VALUES ($1,'idem-a','A')`, [TENANT_A]);
    await adminPool.query(`INSERT INTO agent(agent_id, tenant_id) VALUES ('idem-a',$1)`, [TENANT_A]);

    process.env.PGUSER = 'vigie_app';
    process.env.PGPASSWORD = 'vigie';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    await adminPool?.end();
  });

  const srv = (): ReturnType<typeof request> => request(app.getHttpServer());
  const ingestToken = (): Promise<string> => oidc.sign({ sub: 'gw', tenant: TENANT_A, roles: ['ingest'] });
  const countVuln = async (): Promise<number> =>
    Number((await adminPool.query(`SELECT count(*)::int AS n FROM vulnerability WHERE tenant_id = $1`, [TENANT_A])).rows[0].n);

  it('même Idempotency-Key => un seul enregistrement, 2e appel marqué replayed', async () => {
    const token = `Bearer ${await ingestToken()}`;
    const before = await countVuln();
    const key = 'evt-42';
    const first = await srv().post('/v1/ingest/wazuh').set('Authorization', token).set('Idempotency-Key', key).send(VULN_ALERT);
    const second = await srv().post('/v1/ingest/wazuh').set('Authorization', token).set('Idempotency-Key', key).send(VULN_ALERT);
    expect(first.body.replayed).toBe(false);
    expect(second.body.replayed).toBe(true);
    expect(second.body.id).toBe(first.body.id); // même résultat rejoué
    expect(await countVuln()).toBe(before + 1); // un seul insert malgré 2 livraisons
  });

  it('sans en-tête, deux fois le même payload => dédoublonné par hachage', async () => {
    const token = `Bearer ${await ingestToken()}`;
    const before = await countVuln();
    const a = await srv().post('/v1/ingest/wazuh').set('Authorization', token).send(VULN_ALERT);
    const b = await srv().post('/v1/ingest/wazuh').set('Authorization', token).send(VULN_ALERT);
    expect(a.body.replayed).toBe(false);
    expect(b.body.replayed).toBe(true);
    expect(await countVuln()).toBe(before + 1);
  });

  it('une clé différente => nouvel enregistrement (événement distinct)', async () => {
    const token = `Bearer ${await ingestToken()}`;
    const before = await countVuln();
    const r = await srv().post('/v1/ingest/wazuh').set('Authorization', token).set('Idempotency-Key', 'evt-distinct').send({
      agent: { id: 'idem-a' },
      rule: { id: '200', level: LEVEL_INCIDENT, description: 'ransomware', groups: ['ransomware'] },
    });
    expect(r.status).toBe(HttpStatus.CREATED);
    expect(r.body.kind).toBe('incident');
    expect(r.body.replayed).toBe(false);
    expect(await countVuln()).toBe(before); // c'est un incident, pas une vuln
  });
});
