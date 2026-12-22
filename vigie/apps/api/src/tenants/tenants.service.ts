import { Injectable } from '@nestjs/common';
import { AdminService } from '../admin/admin.service';
import { DbService } from '../db/db.service';

export interface ProfileFlags {
  is_manufacturer: boolean;
  is_essential_entity: boolean;
  is_financial_entity: boolean;
}

export interface CreateTenantInput {
  slug: string;
  name: string;
  profile?: ProfileFlags;
}

export interface TenantView {
  id: string;
  slug: string;
  name: string;
  status: string;
  created_at: Date;
}

/**
 * Provisioning des tenants (opération PLATEFORME). Crée le tenant puis, sous le
 * contexte RLS du NOUVEAU tenant, initialise son profil réglementaire (le
 * WITH CHECK de la politique impose tenant_id = app_tenant()). La gestion des
 * utilisateurs (premier administrateur) relève de l'IdP (Keycloak).
 */
@Injectable()
export class TenantsService {
  constructor(
    private readonly db: DbService,
    private readonly admin: AdminService,
  ) {}

  async create(input: CreateTenantInput): Promise<{ id: string; slug: string; name: string } | null> {
    const t = await this.db.createTenant(input.slug, input.name);
    if (!t) return null; // slug déjà pris
    if (input.profile) await this.admin.setProfile(t.id, input.profile);
    return { id: t.id, slug: input.slug, name: input.name };
  }

  list(): Promise<TenantView[]> {
    return this.db.listTenants();
  }
}
