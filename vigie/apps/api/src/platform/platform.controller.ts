import { Controller, ForbiddenException, Get, Header, Req } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext } from '../auth/auth.guard';
import { PlatformService, type PlatformComplianceOverview } from './platform.service';
import { overviewToCsv } from './csv';

type AuthedRequest = Request & { auth: AuthContext };

const PLATFORM_ROLE = 'platform';

function requirePlatform(req: AuthedRequest): void {
  if (!req.auth.roles.includes(PLATFORM_ROLE)) throw new ForbiddenException(`rôle '${PLATFORM_ROLE}' requis`);
}

@Controller('platform')
export class PlatformController {
  constructor(private readonly svc: PlatformService) {}

  @Get('compliance')
  compliance(@Req() req: AuthedRequest): Promise<PlatformComplianceOverview> {
    requirePlatform(req);
    return this.svc.complianceOverview();
  }

  // Même agrégation, export CSV (RFC 4180) pour tableaux de bord / revues GRC.
  @Get('compliance.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="posture-parc-vigie.csv"')
  async complianceCsv(@Req() req: AuthedRequest): Promise<string> {
    requirePlatform(req);
    return overviewToCsv(await this.svc.complianceOverview());
  }
}
