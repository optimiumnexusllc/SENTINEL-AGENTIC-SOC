import { BadRequestException, Body, Controller, ForbiddenException, Get, HttpCode, HttpStatus, NotFoundException, Param, Post, Put, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext } from '../auth/auth.guard';
import { NotificationsService, type NotificationRow, type ScanResult, type WebhookConfig, type DispatchResult, type WebhookDeliveryRow, type RetryResult } from './notifications.service';

type AuthedRequest = Request & { auth: AuthContext };

const RESPONDER_ROLE = 'responder';
const PLATFORM_ROLE = 'platform';
const SECRET_MIN_LENGTH = 16;
const LOOPBACK_HOSTS: readonly string[] = ['localhost', '127.0.0.1', '[::1]', '::1'];
const DELIVERIES_DEFAULT_LIMIT = 50;
const DELIVERIES_MAX_LIMIT = 200;
const DECIMAL_RADIX = 10;

// Borne le paramètre ?limit= du journal : défaut 50, plafond 200, minimum 1.
function clampLimit(raw: unknown): number {
  if (typeof raw !== 'string') return DELIVERIES_DEFAULT_LIMIT;
  const n = Number.parseInt(raw, DECIMAL_RADIX);
  if (Number.isNaN(n) || n < 1) return DELIVERIES_DEFAULT_LIMIT;
  return Math.min(n, DELIVERIES_MAX_LIMIT);
}

// URL de webhook acceptée : https partout, ou http UNIQUEMENT vers le loopback
// (serveur local de test/dev). Accepte "https://hooks.acme.io/x" et
// "http://127.0.0.1:9000/x" ; rejette "http://evil.example/x" et "ftp://…".
function isAllowedWebhookUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  try {
    const u = new URL(value);
    if (u.protocol === 'https:') return true;
    return u.protocol === 'http:' && LOOPBACK_HOSTS.includes(u.hostname);
  } catch {
    return false;
  }
}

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

  // État de configuration du webhook (URL visible ; secret jamais renvoyé).
  @Get('webhook')
  webhook(@Req() req: AuthedRequest): Promise<WebhookConfig> {
    return this.svc.getWebhook(req.auth.tenant);
  }

  // Configure le webhook de livraison (URL https + secret de signature).
  @Put('webhook')
  @HttpCode(HttpStatus.OK)
  async setWebhook(
    @Req() req: AuthedRequest,
    @Body() body: { url?: unknown; secret?: unknown },
  ): Promise<{ configured: boolean }> {
    if (!req.auth.roles.includes(RESPONDER_ROLE)) throw new ForbiddenException(`rôle '${RESPONDER_ROLE}' requis`);
    if (!isAllowedWebhookUrl(body?.url)) throw new BadRequestException("'url' doit être une URL https (http autorisé en loopback)");
    if (typeof body?.secret !== 'string' || body.secret.length < SECRET_MIN_LENGTH) {
      throw new BadRequestException(`'secret' requis (>= ${SECRET_MIN_LENGTH} caractères)`);
    }
    await this.svc.setWebhook(req.auth.tenant, body.url, body.secret);
    return { configured: true };
  }

  // Livre les notifications ouvertes non livrées du tenant à son webhook (signé).
  @Post('dispatch')
  @HttpCode(HttpStatus.OK)
  dispatch(@Req() req: AuthedRequest): Promise<DispatchResult> {
    if (!req.auth.roles.includes(RESPONDER_ROLE)) throw new ForbiddenException(`rôle '${RESPONDER_ROLE}' requis`);
    return this.svc.dispatch(req.auth.tenant);
  }

  // Dispatch PLATEFORME : tous les tenants actifs (opérateur, planifié).
  @Post('dispatch-all')
  @HttpCode(HttpStatus.OK)
  dispatchAll(@Req() req: AuthedRequest): Promise<{ tenants: number; delivered: number }> {
    if (!req.auth.roles.includes(PLATFORM_ROLE)) throw new ForbiddenException(`rôle '${PLATFORM_ROLE}' requis`);
    return this.svc.dispatchAll();
  }

  // Journal de livraison webhook (tentatives, statut, durée). Lecture seule.
  @Get('deliveries')
  deliveries(@Req() req: AuthedRequest, @Query('limit') limit?: string): Promise<WebhookDeliveryRow[]> {
    return this.svc.deliveries(req.auth.tenant, clampLimit(limit));
  }

  // Ré-arme les livraisons en backoff (après correction de l'endpoint) et re-dispatch.
  @Post('deliveries/retry')
  @HttpCode(HttpStatus.OK)
  retryDeliveries(@Req() req: AuthedRequest): Promise<RetryResult> {
    if (!req.auth.roles.includes(RESPONDER_ROLE)) throw new ForbiddenException(`rôle '${RESPONDER_ROLE}' requis`);
    return this.svc.retryDeliveries(req.auth.tenant, req.auth.sub);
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
