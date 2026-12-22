import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Put,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext } from '../auth/auth.guard';
import { BillingService, type BillingPlan, type PlanInput, type UsageStatement } from './billing.service';

type AuthedRequest = Request & { auth: AuthContext };

const PLATFORM_ROLE = 'platform';
const ADMIN_ROLE = 'admin';
const CURRENCY_LEN = 3;

// UUID canonique (version 1–5, variant 8–b). Accepte
// '11111111-1111-4111-8111-111111111111' ; rejette 'abc' et un groupe non hexa.
// https://regex101.com/?regex=%5E%5B0-9a-f%5D%7B8%7D-%5B0-9a-f%5D%7B4%7D-%5B1-5%5D%5B0-9a-f%5D%7B3%7D-%5B89ab%5D%5B0-9a-f%5D%7B3%7D-%5B0-9a-f%5D%7B12%7D%24
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function requirePlatform(req: AuthedRequest): void {
  if (!req.auth.roles.includes(PLATFORM_ROLE)) throw new ForbiddenException(`rôle '${PLATFORM_ROLE}' requis`);
}

// Lecture du relevé propre au tenant : son administrateur, ou la plateforme.
function requireBillingRead(req: AuthedRequest): string {
  const roles = req.auth.roles;
  if (!roles.includes(ADMIN_ROLE) && !roles.includes(PLATFORM_ROLE)) {
    throw new ForbiddenException(`rôle '${ADMIN_ROLE}' ou '${PLATFORM_ROLE}' requis`);
  }
  return req.auth.tenant;
}

function asCents(value: unknown, field: string): number {
  if (!Number.isInteger(value) || (value as number) < 0) {
    throw new BadRequestException(`champ '${field}' (entier ≥ 0, en centimes) requis`);
  }
  return value as number;
}

// Devise ISO-4217 : 3 lettres majuscules. Validée sans regex (évite une regex
// de plus) : longueur exacte et caractères A–Z uniquement.
function asCurrency(value: unknown): string {
  if (typeof value !== 'string' || value.length !== CURRENCY_LEN || ![...value].every((ch) => ch >= 'A' && ch <= 'Z')) {
    throw new BadRequestException("champ 'currency' (3 lettres majuscules ISO-4217) requis");
  }
  return value;
}

function readPlan(body: Record<string, unknown>): PlanInput {
  return {
    currency: asCurrency(body?.currency),
    base_cents: asCents(body?.base_cents, 'base_cents'),
    incident_rate_cents: asCents(body?.incident_rate_cents, 'incident_rate_cents'),
    agent_rate_cents: asCents(body?.agent_rate_cents, 'agent_rate_cents'),
    vuln_rate_cents: asCents(body?.vuln_rate_cents, 'vuln_rate_cents'),
  };
}

@Controller('billing')
export class BillingController {
  constructor(private readonly svc: BillingService) {}

  // La plateforme pose la grille d'un tenant NOMMÉ (id en chemin, pas du jeton).
  @Put('plans/:tenantId')
  setPlan(
    @Req() req: AuthedRequest,
    @Param('tenantId') tenantId: string,
    @Body() body: Record<string, unknown>,
  ): Promise<BillingPlan> {
    requirePlatform(req);
    if (!UUID_RE.test(tenantId)) throw new BadRequestException("'tenantId' (UUID) invalide");
    return this.svc.setPlan(tenantId, readPlan(body));
  }

  @Get('plan')
  async getPlan(@Req() req: AuthedRequest): Promise<BillingPlan> {
    const plan = await this.svc.getPlan(requireBillingRead(req));
    if (!plan) throw new NotFoundException('aucune grille tarifaire pour ce tenant');
    return plan;
  }

  @Get('usage')
  usage(@Req() req: AuthedRequest, @Query('period') period?: string): Promise<UsageStatement> {
    const tenant = requireBillingRead(req);
    if (!period) throw new BadRequestException("paramètre 'period' (YYYY-MM) requis");
    return this.svc.usage(tenant, period);
  }
}
