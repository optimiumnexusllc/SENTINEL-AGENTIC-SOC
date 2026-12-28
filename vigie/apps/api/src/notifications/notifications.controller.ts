import { Controller, ForbiddenException, Get, HttpCode, HttpStatus, NotFoundException, Param, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext } from '../auth/auth.guard';
import { NotificationsService, type NotificationRow, type ScanResult } from './notifications.service';

type AuthedRequest = Request & { auth: AuthContext };

const RESPONDER_ROLE = 'responder';
const PLATFORM_ROLE = 'platform';

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly svc: NotificationsService) {}

  // Liste des notifications du tenant. ?open=1 -> non acquittées seulement.
  @Get()
  list(@Req() req: AuthedRequest, @Query('open') open?: string): Promise<NotificationRow[]> {
    return this.svc.list(req.auth.tenant, open === '1' || open === 'true');
  }

  // Évalue l'état et enregistre les notifications manquantes (idempotent).
  @Post('scan')
  @HttpCode(HttpStatus.OK)
  scan(@Req() req: AuthedRequest): Promise<ScanResult> {
    if (!req.auth.roles.includes(RESPONDER_ROLE)) throw new ForbiddenException(`rôle '${RESPONDER_ROLE}' requis`);
    return this.svc.scan(req.auth.tenant);
  }

  // Scan PLATEFORME : tous les tenants actifs (opérateur, planifié par CronJob).
  @Post('scan-all')
  @HttpCode(HttpStatus.OK)
  scanAll(@Req() req: AuthedRequest): Promise<{ tenants: number; created: number; per_tenant: { tenant: string; created: number }[] }> {
    if (!req.auth.roles.includes(PLATFORM_ROLE)) throw new ForbiddenException(`rôle '${PLATFORM_ROLE}' requis`);
    return this.svc.scanAll();
  }

  // Acquitte une notification (clôt l'occurrence), audité.
  @Post(':id/ack')
  @HttpCode(HttpStatus.OK)
  async ack(@Req() req: AuthedRequest, @Param('id') id: string): Promise<{ id: string; acknowledged: boolean }> {
    if (!req.auth.roles.includes(RESPONDER_ROLE)) throw new ForbiddenException(`rôle '${RESPONDER_ROLE}' requis`);
    const ok = await this.svc.acknowledge(req.auth.tenant, id, req.auth.sub);
    if (!ok) throw new NotFoundException('notification introuvable');
    return { id, acknowledged: true };
  }
}
