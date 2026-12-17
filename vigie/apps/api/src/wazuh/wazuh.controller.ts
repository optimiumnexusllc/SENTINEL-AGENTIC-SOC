import { Body, Controller, ForbiddenException, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext } from '../auth/auth.guard';
import { WazuhService, type IngestResult } from './wazuh.service';
import type { WazuhAlert } from './wazuh.adapter';

type AuthedRequest = Request & { auth: AuthContext };

/**
 * Endpoint machine-à-machine : l'agent-gateway pousse les alertes Wazuh. Exige
 * le rôle `ingest`. Le tenant du jeton de l'appelant est IGNORÉ : le tenant est
 * résolu depuis l'agent de l'alerte (cf. WazuhService).
 */
@Controller('ingest/wazuh')
export class WazuhController {
  constructor(private readonly svc: WazuhService) {}

  @Post()
  ingest(@Req() req: AuthedRequest, @Body() alert: WazuhAlert): Promise<IngestResult> {
    if (!req.auth.roles.includes('ingest')) {
      throw new ForbiddenException('rôle ingest requis');
    }
    return this.svc.ingest(alert);
  }
}
