import { Controller, ForbiddenException, Get, Req } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext } from '../auth/auth.guard';
import { ComplianceService, type ComplianceMatrix } from './compliance.service';

type AuthedRequest = Request & { auth: AuthContext };

const ADMIN_ROLE = 'admin';
const PLATFORM_ROLE = 'platform';

// Posture de conformité du tenant : réservée à son administrateur ou à la plateforme.
function requireComplianceRead(req: AuthedRequest): string {
  const roles = req.auth.roles;
  if (!roles.includes(ADMIN_ROLE) && !roles.includes(PLATFORM_ROLE)) {
    throw new ForbiddenException(`rôle '${ADMIN_ROLE}' ou '${PLATFORM_ROLE}' requis`);
  }
  return req.auth.tenant;
}

@Controller('compliance')
export class ComplianceController {
  constructor(private readonly svc: ComplianceService) {}

  @Get('matrix')
  matrix(@Req() req: AuthedRequest): Promise<ComplianceMatrix> {
    return this.svc.matrix(requireComplianceRead(req));
  }
}
