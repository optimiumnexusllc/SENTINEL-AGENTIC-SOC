import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext } from '../auth/auth.guard';
import { TenantsService, type ProfileFlags, type TenantView } from './tenants.service';

type AuthedRequest = Request & { auth: AuthContext };
const PLATFORM_ROLE = 'platform';

// Slug de tenant : minuscule, commence par une lettre, 2 à 31 caractères parmi
// [a-z0-9-]. Accepte "acme-corp", rejette "Acme" et "1x". (Miroir du CHECK DB.)
// https://regex101.com/?regex=%5E%5Ba-z%5D%5Ba-z0-9-%5D%7B1%2C30%7D%24
const SLUG_RE = /^[a-z][a-z0-9-]{1,30}$/;

interface CreateResponse {
  id: string;
  slug: string;
  name: string;
  provisioning: { idp: string; realm: string; tenant_claim: string; note: string };
}

function requirePlatform(req: AuthedRequest): void {
  if (!req.auth.roles.includes(PLATFORM_ROLE)) throw new ForbiddenException(`rôle '${PLATFORM_ROLE}' requis`);
}

function readProfile(value: unknown): ProfileFlags | undefined {
  if (typeof value !== 'object' || value === null) return undefined;
  const p = value as Record<string, unknown>;
  return {
    is_manufacturer: p.is_manufacturer === true,
    is_essential_entity: p.is_essential_entity === true,
    is_financial_entity: p.is_financial_entity === true,
  };
}

@Controller('tenants')
export class TenantsController {
  constructor(private readonly svc: TenantsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  async create(@Req() req: AuthedRequest, @Body() body: Record<string, unknown>): Promise<CreateResponse> {
    requirePlatform(req);
    const slug = typeof body?.slug === 'string' ? body.slug : '';
    const name = typeof body?.name === 'string' ? body.name.trim() : '';
    if (!SLUG_RE.test(slug)) throw new BadRequestException("'slug' invalide (minuscules, lettre initiale, 2–31 car.)");
    if (!name) throw new BadRequestException("'name' requis");

    const created = await this.svc.create({ slug, name, profile: readProfile(body?.profile) });
    if (!created) throw new ConflictException('slug déjà utilisé');

    return {
      ...created,
      provisioning: {
        idp: 'keycloak',
        realm: 'vigie',
        tenant_claim: created.id,
        note: `Créer le premier administrateur dans Keycloak : utilisateur avec l'attribut tenant=${created.id} et le rôle realm 'admin'.`,
      },
    };
  }

  @Get()
  list(@Req() req: AuthedRequest): Promise<TenantView[]> {
    requirePlatform(req);
    return this.svc.list();
  }
}
