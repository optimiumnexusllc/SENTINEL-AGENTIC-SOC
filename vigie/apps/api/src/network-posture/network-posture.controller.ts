import { BadRequestException, Body, Controller, ForbiddenException, Get, NotFoundException, Put, Req } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext } from '../auth/auth.guard';
import {
  NetworkPostureService,
  type AdminSurface,
  type NetworkPosture,
  type NetworkPostureEvent,
  type NetworkPostureInput,
} from './network-posture.service';

type AuthedRequest = Request & { auth: AuthContext };

const ADMIN_ROLE = 'admin';
const SURFACES: readonly AdminSurface[] = ['open', 'restricted', 'unknown'];
const RESTRICTED: AdminSurface = 'restricted';

function requireAdmin(req: AuthedRequest): string {
  if (!req.auth.roles.includes(ADMIN_ROLE)) throw new ForbiddenException(`rôle '${ADMIN_ROLE}' requis`);
  return req.auth.tenant;
}

function parseSurface(value: unknown): AdminSurface {
  const match = SURFACES.find((s) => s === value);
  if (match === undefined) {
    throw new BadRequestException(`champ 'admin_surface' requis parmi ${SURFACES.join(', ')}`);
  }
  return match;
}

// admin_cidr : obligatoire (non vide) quand la surface est restreinte ; forcé à
// null sinon (une surface ouverte ou inconnue n'a pas de plage). On ne valide pas
// ici le format CIDR : SENTINEL (plateforme de confiance) l'a déjà appliqué au
// pare-feu, et le champ est purement informatif côté portail.
function parseInput(body: unknown): NetworkPostureInput {
  const data = (body ?? {}) as Record<string, unknown>;
  const surface = parseSurface(data.admin_surface);
  if (surface !== RESTRICTED) return { admin_surface: surface, admin_cidr: null };
  const cidr = data.admin_cidr;
  if (typeof cidr !== 'string' || cidr.trim().length === 0) {
    throw new BadRequestException("champ 'admin_cidr' (plage) requis quand admin_surface = 'restricted'");
  }
  return { admin_surface: surface, admin_cidr: cidr.trim() };
}

/**
 * Posture réseau du tenant. Lecture par le portail (tuile de score) ; écriture par
 * SENTINEL, authentifié pour ce tenant (upsert). tenant_id vient de l'identité,
 * jamais du corps. Hors tenant → aucune ligne visible (RLS fail-closed) → null.
 */
@Controller('admin')
export class NetworkPostureController {
  constructor(private readonly svc: NetworkPostureService) {}

  // 404 quand aucune posture n'a été remontée (ou hors tenant : RLS => aucune
  // ligne visible). Le portail traduit 404 en « pas de signal réseau ».
  @Get('network-posture')
  async get(@Req() req: AuthedRequest): Promise<NetworkPosture> {
    const posture = await this.svc.get(requireAdmin(req));
    if (posture === null) throw new NotFoundException('aucune posture réseau remontée');
    return posture;
  }

  @Put('network-posture')
  set(@Req() req: AuthedRequest, @Body() body: unknown): Promise<NetworkPosture> {
    const tenant = requireAdmin(req);
    return this.svc.set(tenant, parseInput(body));
  }

  // Journal d'audit des changements de posture (du plus récent au plus ancien).
  @Get('network-posture/history')
  historyList(@Req() req: AuthedRequest): Promise<NetworkPostureEvent[]> {
    return this.svc.history(requireAdmin(req));
  }
}
