import { ConflictException, Controller, ForbiddenException, Get, Header, Post, Req } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext } from '../auth/auth.guard';
import { PlatformService, type IssueAllReport, type PlatformComplianceOverview } from './platform.service';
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

  // ÉMISSION GROUPÉE sous leadership : ré-émet + archive les relevés non archivés.
  // Une seule réplique l'exécute (actif/actif) ; sinon 409 (déjà en cours).
  @Post('compliance/issue-all')
  async issueAll(@Req() req: AuthedRequest): Promise<IssueAllReport> {
    requirePlatform(req);
    const report = await this.svc.issueAll(req.auth.sub);
    if (!report.ran) {
      throw new ConflictException('émission groupée déjà en cours sur une autre réplique (leadership détenu)');
    }
    return report;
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
