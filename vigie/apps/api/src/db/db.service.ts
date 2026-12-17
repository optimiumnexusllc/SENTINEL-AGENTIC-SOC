import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool, PoolClient } from 'pg';

/**
 * Accès PostgreSQL scopé au tenant. La connexion utilise un rôle NON
 * superutilisateur (sinon la RLS serait contournée). Chaque unité de travail
 * ouvre une transaction et pose `app.tenant` en LOCAL : toutes les requêtes à
 * l'intérieur sont filtrées par la politique RLS (cf. packages/db/schema.sql).
 */
@Injectable()
export class DbService implements OnModuleDestroy {
  private readonly pool = new Pool(); // paramètres via variables PG* (PGUSER=vigie_app…)

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }

  /**
   * Résout le tenant (et l'actif) d'un agent. C'est LA requête inter-tenant,
   * faite AVANT de connaître le tenant : la table `agent` n'a pas de RLS et
   * sert à déterminer le tenant d'une alerte entrante. Toutes les écritures qui
   * suivent passent par withTenant() et sont donc filtrées par la RLS.
   */
  async resolveAgent(agentId: string): Promise<{ tenant: string; assetId: string | null } | null> {
    const r = await this.pool.query<{ tenant_id: string; asset_id: string | null }>(
      'SELECT tenant_id, asset_id FROM agent WHERE agent_id = $1',
      [agentId],
    );
    if (r.rows.length === 0) return null;
    return { tenant: r.rows[0].tenant_id, assetId: r.rows[0].asset_id };
  }

  async withTenant<T>(tenantId: string, fn: (c: PoolClient) => Promise<T>): Promise<T> {
    const client = await this.pool.connect();
    try {
      await client.query('BEGIN');
      // set_config(..., true) == SET LOCAL : limité à la transaction. Paramétré.
      await client.query('SELECT set_config($1, $2, true)', ['app.tenant', tenantId]);
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
}
