import { Controller, ForbiddenException, Get, Req } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext } from '../auth/auth.guard';
import { PlatformService, type PlatformComplianceOverview } from './platform.service';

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
}
