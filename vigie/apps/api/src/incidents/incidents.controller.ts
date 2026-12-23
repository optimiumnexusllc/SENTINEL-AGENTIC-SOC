import { Controller, Get, NotFoundException, Param, Req } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext } from '../auth/auth.guard';
import { IncidentsService, type IncidentRow, type NotificationDossier, type OpenDeadlines } from './incidents.service';

type AuthedRequest = Request & { auth: AuthContext };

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

  @Get(':id/notification')
  async notification(@Req() req: AuthedRequest, @Param('id') id: string): Promise<NotificationDossier> {
    const dossier = await this.svc.notification(req.auth.tenant, id);
    // null = incident absent OU hors tenant (RLS) : dans les deux cas 404.
    if (!dossier) throw new NotFoundException('incident introuvable');
    return dossier;
  }
}
