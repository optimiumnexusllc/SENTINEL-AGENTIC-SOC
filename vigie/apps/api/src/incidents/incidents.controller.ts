import { BadRequestException, Body, Controller, ForbiddenException, Get, HttpCode, HttpStatus, NotFoundException, Param, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext } from '../auth/auth.guard';
import { IncidentsService, type IncidentRow, type NotificationDossier, type OpenDeadlines } from './incidents.service';
import type { IncidentSlaSummary } from './incident-sla';
import { parseAssignee, type LifecycleSummary } from './incident-lifecycle';

type AuthedRequest = Request & { auth: AuthContext };

const RESPONDER_ROLE = 'responder';

@Controller('incidents')
export class IncidentsController {
  constructor(private readonly svc: IncidentsService) {}

  @Get()
  list(@Req() req: AuthedRequest): Promise<IncidentRow[]> {
    return this.svc.list(req.auth.tenant);
  }

  // Déclaré AVANT :id/notification pour ne pas être capté comme un id.
  @Get('deadlines')
  deadlines(@Req() req: AuthedRequest): Promise<OpenDeadlines> {
    return this.svc.openDeadlines(req.auth.tenant);
  }

  // Résumé SLA d'acquittement (lecture seule, RLS). Avant :id pour l'ordre.
  @Get('sla')
  sla(@Req() req: AuthedRequest): Promise<IncidentSlaSummary> {
    return this.svc.slaSummary(req.auth.tenant);
  }

  // Métriques de cycle de vie MTTA/MTTR (lecture seule, RLS). Avant :id.
  @Get('metrics')
  metrics(@Req() req: AuthedRequest): Promise<LifecycleSummary> {
    return this.svc.lifecycleMetrics(req.auth.tenant);
  }

  // Assignation d'un incident à un analyste — rôle responder, audité.
  @Post(':id/assign')
  @HttpCode(HttpStatus.OK)
  async assign(
    @Req() req: AuthedRequest,
    @Param('id') id: string,
    @Body() body: { assignee?: unknown },
  ): Promise<{ id: string; assigned_to: string }> {
    if (!req.auth.roles.includes(RESPONDER_ROLE)) throw new ForbiddenException(`rôle '${RESPONDER_ROLE}' requis`);
    let assignee: string;
    try {
      assignee = parseAssignee(body?.assignee);
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }
    const ok = await this.svc.assign(req.auth.tenant, id, assignee, req.auth.sub);
    if (!ok) throw new NotFoundException('incident introuvable');
    return { id, assigned_to: assignee };
  }

  // Résolution (clôture opérationnelle) d'un incident — rôle responder, audité.
  @Post(':id/resolve')
  @HttpCode(HttpStatus.OK)
  async resolve(@Req() req: AuthedRequest, @Param('id') id: string): Promise<{ id: string; resolved: boolean }> {
    if (!req.auth.roles.includes(RESPONDER_ROLE)) throw new ForbiddenException(`rôle '${RESPONDER_ROLE}' requis`);
    const ok = await this.svc.resolve(req.auth.tenant, id, req.auth.sub);
    if (!ok) throw new NotFoundException('incident introuvable');
    return { id, resolved: true };
  }

  // Acquittement (prise en charge) d'un incident — rôle responder, audité.
  @Post(':id/ack')
  @HttpCode(HttpStatus.OK)
  async ack(@Req() req: AuthedRequest, @Param('id') id: string): Promise<{ id: string; acknowledged: boolean }> {
    if (!req.auth.roles.includes(RESPONDER_ROLE)) throw new ForbiddenException(`rôle '${RESPONDER_ROLE}' requis`);
    const ok = await this.svc.acknowledge(req.auth.tenant, id, req.auth.sub);
    if (!ok) throw new NotFoundException('incident introuvable');
    return { id, acknowledged: true };
  }

  @Get(':id/notification')
  async notification(@Req() req: AuthedRequest, @Param('id') id: string): Promise<NotificationDossier> {
    const dossier = await this.svc.notification(req.auth.tenant, id);
    // null = incident absent OU hors tenant (RLS) : dans les deux cas 404.
    if (!dossier) throw new NotFoundException('incident introuvable');
    return dossier;
  }
}
