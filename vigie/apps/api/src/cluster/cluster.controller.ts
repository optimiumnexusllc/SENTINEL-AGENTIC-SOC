import { Controller, ForbiddenException, Get, Req } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext } from '../auth/auth.guard';
import { ClusterService, type ClusterStatus } from './cluster.service';

type AuthedRequest = Request & { auth: AuthContext };

const ADMIN_ROLE = 'admin';
const PLATFORM_ROLE = 'platform';

// État du cluster : supervision réservée à un administrateur ou à la plateforme.
function requireClusterRead(req: AuthedRequest): void {
  const roles = req.auth.roles;
  if (!roles.includes(ADMIN_ROLE) && !roles.includes(PLATFORM_ROLE)) {
    throw new ForbiddenException(`rôle '${ADMIN_ROLE}' ou '${PLATFORM_ROLE}' requis`);
  }
}

@Controller('cluster')
export class ClusterController {
  constructor(private readonly svc: ClusterService) {}

  // Rôle du nœud (primaire/standby), réplicas de lecture, capacité d'élection.
  @Get('status')
  status(@Req() req: AuthedRequest): Promise<ClusterStatus> {
    requireClusterRead(req);
    return this.svc.status();
  }
}
