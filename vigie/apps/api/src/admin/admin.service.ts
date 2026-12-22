import { BadRequestException, ConflictException, Injectable } from '@nestjs/common';
import { DbService } from '../db/db.service';

export interface EnrollInput {
  agentId: string;
  assetId: string | null;
}

export interface ImportItem {
  agentId: string;
  hostname?: string | null;
  criticality?: string;
  exposure?: string;
}

export interface ImportResult {
  agent_id: string;
  status?: 'created' | 'updated';
  asset_id?: string | null;
  error?: string;
}

const DEFAULT_CRITICALITY = 'moyenne';
const DEFAULT_EXPOSURE = 'interne-etendu';

export interface AgentView {
  agent_id: string;
  asset_id: string | null;
  enrolled_at: Date;
}

export interface TenantProfile {
  is_manufacturer: boolean;
  is_essential_entity: boolean;
  is_financial_entity: boolean;
  declared: boolean;
}

/**
 * Administration tenant : enrôlement d'agents et déclaration du profil
 * réglementaire. Tout est scopé au tenant de l'appelant (jamais au corps) :
 *   - l'actif lié est validé SOUS RLS (il doit appartenir au tenant) ;
 *   - le profil s'upsert avec tenant_id = app_tenant() (RLS WITH CHECK) ;
 *   - l'agent s'enrôle pour le tenant de l'appelant, sans pouvoir revendiquer
 *     celui d'un autre tenant (409).
 */
@Injectable()
export class AdminService {
  constructor(private readonly db: DbService) {}

  async enroll(tenant: string, input: EnrollInput): Promise<{ status: string; agent_id: string; asset_id: string | null }> {
    // Si un actif est fourni, il DOIT appartenir au tenant : vérifié sous RLS.
    if (input.assetId !== null) {
      const ok = await this.db.withTenant(tenant, async (c) =>
        (await c.query('SELECT 1 FROM asset WHERE id = $1', [input.assetId])).rows.length > 0,
      );
      if (!ok) throw new BadRequestException('actif inconnu pour ce tenant');
    }
    const res = await this.db.enrollAgent(tenant, input.agentId, input.assetId);
    if (res.status === 'conflict') {
      throw new ConflictException("cet identifiant d'agent est déjà enrôlé par un autre tenant");
    }
    return { status: res.status, agent_id: input.agentId, asset_id: res.assetId };
  }

  listAgents(tenant: string): Promise<AgentView[]> {
    return this.db.listAgents(tenant);
  }

  /** Crée l'actif s'il n'existe pas (par hostname, sous RLS), renvoie son id. */
  private createOrGetAsset(tenant: string, hostname: string, criticality: string, exposure: string): Promise<string> {
    return this.db.withTenant(tenant, async (c) => {
      const found = await c.query<{ id: string }>('SELECT id FROM asset WHERE hostname = $1 LIMIT 1', [hostname]);
      if (found.rows.length > 0) return found.rows[0].id;
      const created = await c.query<{ id: string }>(
        `INSERT INTO asset (tenant_id, hostname, criticality, exposure)
         VALUES (app_tenant(), $1, $2, $3) RETURNING id`,
        [hostname, criticality, exposure],
      );
      return created.rows[0].id;
    });
  }

  /**
   * Import en masse (migration d'un parc Wazuh existant) : pour chaque agent,
   * crée l'actif depuis son hôte puis l'enrôle. Résultats PAR agent : un agent
   * détenu par un autre tenant échoue (conflict) sans interrompre le lot.
   * Séquentiel pour un résultat déterministe et borné.
   */
  async importAgents(tenant: string, items: ImportItem[]): Promise<{ imported: number; results: ImportResult[] }> {
    const results = await items.reduce<Promise<ImportResult[]>>(async (prev, item) => {
      const acc = await prev;
      try {
        const assetId = item.hostname
          ? await this.createOrGetAsset(tenant, item.hostname, item.criticality ?? DEFAULT_CRITICALITY, item.exposure ?? DEFAULT_EXPOSURE)
          : null;
        const res = await this.db.enrollAgent(tenant, item.agentId, assetId);
        if (res.status === 'conflict') {
          return [...acc, { agent_id: item.agentId, error: 'conflict' }];
        }
        return [...acc, { agent_id: item.agentId, status: res.status, asset_id: res.assetId }];
      } catch {
        return [...acc, { agent_id: item.agentId, error: 'error' }];
      }
    }, Promise.resolve([]));
    const imported = results.filter((r) => r.status !== undefined).length;
    return { imported, results };
  }

  async getProfile(tenant: string): Promise<TenantProfile> {
    const row = await this.db.withTenantRead(tenant, async (c) =>
      (
        await c.query<Omit<TenantProfile, 'declared'>>(
          'SELECT is_manufacturer, is_essential_entity, is_financial_entity FROM tenant_profile LIMIT 1',
        )
      ).rows[0] ?? null,
    );
    if (!row) {
      return { is_manufacturer: false, is_essential_entity: false, is_financial_entity: false, declared: false };
    }
    return { ...row, declared: true };
  }

  async setProfile(
    tenant: string,
    flags: { is_manufacturer: boolean; is_essential_entity: boolean; is_financial_entity: boolean },
  ): Promise<TenantProfile> {
    const row = await this.db.withTenant(tenant, async (c) =>
      (
        await c.query<Omit<TenantProfile, 'declared'>>(
          // tenant_id = app_tenant() : jamais depuis le corps (RLS WITH CHECK).
          `INSERT INTO tenant_profile (tenant_id, is_manufacturer, is_essential_entity, is_financial_entity)
           VALUES (app_tenant(), $1, $2, $3)
           ON CONFLICT (tenant_id) DO UPDATE SET
             is_manufacturer = EXCLUDED.is_manufacturer,
             is_essential_entity = EXCLUDED.is_essential_entity,
             is_financial_entity = EXCLUDED.is_financial_entity,
             updated_at = now()
           RETURNING is_manufacturer, is_essential_entity, is_financial_entity`,
          [flags.is_manufacturer, flags.is_essential_entity, flags.is_financial_entity],
        )
      ).rows[0],
    );
    return { ...row, declared: true };
  }
}
