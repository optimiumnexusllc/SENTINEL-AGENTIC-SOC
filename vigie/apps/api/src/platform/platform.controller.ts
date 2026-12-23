import { ConflictException, Controller, ForbiddenException, Get, Header, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { AuthContext } from '../auth/auth.guard';
import { PlatformService, type IssueAllReport, type PlatformComplianceOverview } from './platform.service';
import { overviewToCsv } from './csv';
import type { ArchivalSnapshot } from './snapshot';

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

  // Instantané PROBANT scellé de la posture d'archivage du parc (preuve datée).
  // Empreinte et sceau aussi exposés en en-têtes, comme le relevé de conformité.
  @Get('compliance/archival-snapshot')
  async archivalSnapshot(
    @Req() req: AuthedRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<{ snapshot: ArchivalSnapshot; algorithm: string; digest: string; seal: string | null; signed: boolean }> {
    requirePlatform(req);
    const sealed = await this.svc.archivalSnapshot();
    res.setHeader('X-Content-Digest', sealed.digest);
    if (sealed.seal !== null) res.setHeader('X-Compliance-Seal', sealed.seal);
    return sealed;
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
