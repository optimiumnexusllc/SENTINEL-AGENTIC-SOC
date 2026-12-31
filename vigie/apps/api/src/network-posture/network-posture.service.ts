import { Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { DbService } from '../db/db.service';

export type AdminSurface = 'open' | 'restricted' | 'unknown';

export interface NetworkPosture {
  admin_surface: AdminSurface;
  admin_cidr: string | null;
  updated_at: string;
}

export type NetworkPostureInput = {
  admin_surface: AdminSurface;
  admin_cidr: string | null;
};

export interface NetworkPostureEvent {
  admin_surface: AdminSurface;
  admin_cidr: string | null;
  recorded_at: string;
}

const HISTORY_DEFAULT_LIMIT = 20;
const HISTORY_MAX_LIMIT = 100;

/**
 * Posture réseau d'un tenant (surface d'administration remontée par SENTINEL).
 * Singleton par tenant : lecture et upsert, tenant-scopés (RLS). `tenant_id` vient
 * toujours de l'identité (app_tenant()), jamais du corps de la requête.
 */
@Injectable()
export class NetworkPostureService {
  constructor(private readonly db: DbService) {}

  // Lecture de la posture du tenant courant ; null si rien n'a encore été remonté
  // (dégradation honnête : on ne fabrique pas une posture par défaut).
  get(tenantId: string): Promise<NetworkPosture | null> {
    return this.db.withTenantRead(tenantId, async (c: PoolClient) => {
      const rows = (
        await c.query<NetworkPosture>(
          `SELECT admin_surface, admin_cidr, updated_at FROM network_posture LIMIT 1`,
        )
      ).rows;
      return rows[0] ?? null;
    });
  }

  // Upsert sous le contexte RLS du tenant : tenant_id = app_tenant() (WITH CHECK).
  // Journalise un evenement d'historique UNIQUEMENT quand la posture change reellement
  // (surface ou plage differente, ou premiere remontee), pas a chaque heartbeat du timer.
  set(tenantId: string, input: NetworkPostureInput): Promise<NetworkPosture> {
    return this.db.withTenant(tenantId, async (c: PoolClient) => {
      const previous = (
        await c.query<{ admin_surface: AdminSurface; admin_cidr: string | null }>(
          `SELECT admin_surface, admin_cidr FROM network_posture LIMIT 1`,
        )
      ).rows[0];
      const changed =
        previous === undefined ||
        previous.admin_surface !== input.admin_surface ||
        previous.admin_cidr !== input.admin_cidr;
      const current = (
        await c.query<NetworkPosture>(
          `INSERT INTO network_posture (tenant_id, admin_surface, admin_cidr)
             VALUES (app_tenant(), $1, $2)
           ON CONFLICT (tenant_id) DO UPDATE SET
             admin_surface = EXCLUDED.admin_surface,
             admin_cidr = EXCLUDED.admin_cidr,
             updated_at = now()
           RETURNING admin_surface, admin_cidr, updated_at`,
          [input.admin_surface, input.admin_cidr],
        )
      ).rows[0];
      if (changed) {
        await c.query(
          `INSERT INTO network_posture_history (tenant_id, admin_surface, admin_cidr)
             VALUES (app_tenant(), $1, $2)`,
          [input.admin_surface, input.admin_cidr],
        );
      }
      return current;
    });
  }

  // Journal des changements de posture du tenant, du plus récent au plus ancien.
  history(tenantId: string, limit = HISTORY_DEFAULT_LIMIT): Promise<NetworkPostureEvent[]> {
    const capped = Math.min(Math.max(1, Math.trunc(limit)), HISTORY_MAX_LIMIT);
    return this.db.withTenantRead(tenantId, async (c: PoolClient) =>
      (
        await c.query<NetworkPostureEvent>(
          `SELECT admin_surface, admin_cidr, recorded_at FROM network_posture_history
             ORDER BY recorded_at DESC, id DESC LIMIT $1`,
          [capped],
        )
      ).rows,
    );
  }
}
