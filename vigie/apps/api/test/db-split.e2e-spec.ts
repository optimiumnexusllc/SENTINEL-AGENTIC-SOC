import { Pool } from 'pg';
import { DbService } from '../src/db/db.service';

// Haute disponibilité — séparation lecture/écriture. withTenantRead ouvre une
// transaction READ ONLY (routée vers les réplicas en production) : les lectures
// restent tenant-scopées (RLS) et toute écriture y est REJETÉE. Ici PG_RO_HOST
// n'est pas défini, donc le pool lecture retombe sur le primaire : on prouve la
// sémantique READ ONLY et l'isolation, pas l'aiguillage réseau.

const TENANT_A = 'a1a1a1a1-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const TENANT_B = 'b2b2b2b2-bbbb-4bbb-8bbb-bbbbbbbbbbbb';

describe('DbService — séparation lecture/écriture (HA)', () => {
  let db: DbService;

  beforeAll(async () => {
    const admin = new Pool({
      host: process.env.PGHOST,
      port: Number(process.env.PGPORT) || undefined,
      database: process.env.PGDATABASE,
      user: process.env.PGADMINUSER || 'postgres',
      password: process.env.PGADMINPASSWORD,
    });
    await admin.query(`ALTER ROLE vigie_app WITH LOGIN PASSWORD 'vigie'`);
    await admin.query('TRUNCATE tenant RESTART IDENTITY CASCADE');
    await admin.query(`INSERT INTO tenant(id, slug, name) VALUES ($1,'ha-a','A'), ($2,'ha-b','B')`, [TENANT_A, TENANT_B]);
    await admin.query(`INSERT INTO asset(tenant_id, hostname) VALUES ($1,'host-a')`, [TENANT_A]);
    await admin.end();

    process.env.PGUSER = 'vigie_app';
    process.env.PGPASSWORD = 'vigie';
    delete process.env.PG_RO_HOST; // repli sur le primaire pour le test
    db = new DbService();
  });

  afterAll(async () => {
    await db.onModuleDestroy();
  });

  it('lit les lignes du tenant courant (RLS en lecture)', async () => {
    const rows = await db.withTenantRead(TENANT_A, async (c) =>
      (await c.query<{ hostname: string }>('SELECT hostname FROM asset')).rows,
    );
    expect(rows.map((r) => r.hostname)).toEqual(['host-a']);
  });

  it('isole les lectures par tenant', async () => {
    const rows = await db.withTenantRead(TENANT_B, async (c) =>
      (await c.query('SELECT hostname FROM asset')).rows,
    );
    expect(rows).toHaveLength(0);
  });

  it('REJETTE toute écriture sur le chemin lecture (transaction READ ONLY)', async () => {
    await expect(
      db.withTenantRead(TENANT_A, async (c) =>
        c.query(`INSERT INTO asset (tenant_id, hostname) VALUES (app_tenant(), 'interdit')`),
      ),
    ).rejects.toThrow('read-only');
  });

  it('autorise l’écriture sur le chemin primaire (withTenant)', async () => {
    const rows = await db.withTenant(TENANT_A, async (c) =>
      (await c.query<{ id: string }>(`INSERT INTO asset (tenant_id, hostname) VALUES (app_tenant(), 'host-a2') RETURNING id`)).rows,
    );
    expect(rows).toHaveLength(1);
  });
});
