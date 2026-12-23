import { Pool } from 'pg';
import { DbService } from '../src/db/db.service';

const LOCK = 'test-singleton-job';
const SETTLE_MS = 80; // laisse la 1re tâche acquérir le verrou avant la 2de

const sleep = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

describe('Élection de leader par verrou consultatif PostgreSQL (actif/actif)', () => {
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
    await admin.end();
    process.env.PGUSER = 'vigie_app';
    process.env.PGPASSWORD = 'vigie';
    db = new DbService();
  });

  afterAll(async () => {
    await db.onModuleDestroy();
  });

  it('une seule réplique exécute le travail singleton ; les autres s’abstiennent', async () => {
    let release = (): void => undefined;
    const held = new Promise<void>((r) => {
      release = r;
    });

    // Réplique A : prend le leadership et le GARDE pendant le travail.
    const a = db.withLeadership(LOCK, async () => {
      await held;
      return 'A';
    });
    await sleep(SETTLE_MS);

    // Réplique B : même verrou -> doit s'abstenir (ran=false), sans attendre.
    const b = await db.withLeadership(LOCK, async () => 'B');
    expect(b.ran).toBe(false);
    expect(b.result).toBeUndefined();

    // A termine son travail et relâche le verrou.
    release();
    const aDone = await a;
    expect(aDone.ran).toBe(true);
    expect(aDone.result).toBe('A');

    // Verrou relâché : une nouvelle tentative réussit (le leadership tourne).
    const c = await db.withLeadership(LOCK, async () => 'C');
    expect(c.ran).toBe(true);
    expect(c.result).toBe('C');
  });

  it('des verrous de noms différents n’entrent pas en conflit (travaux parallèles)', async () => {
    const X_RESULT = 'x';
    const Y_RESULT = 'y';
    const [x, y] = await Promise.all([
      db.withLeadership('job-x', async () => X_RESULT),
      db.withLeadership('job-y', async () => Y_RESULT),
    ]);
    expect(x.ran).toBe(true);
    expect(y.ran).toBe(true);
  });
});
