import { ConflictException, Controller, ForbiddenException, Get, Header, HttpCode, HttpStatus, Post, Req, Res, StreamableFile } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { AuthContext } from '../auth/auth.guard';
import { PlatformService, type IssueAllReport, type PlatformComplianceOverview, type SealedSnapshot, type ExportLogHeadSeal, type AnchorResult } from './platform.service';
import type { PostureReport } from './posture';
import type { HealthReport } from './platform-health';
import type { ExportLogRow, AnchorLogRow } from '../db/db.service';
import type { ChainVerifyResult } from './export-chain';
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

  // Instantané PROBANT scellé de la posture d'archivage du parc (preuve datée).
  // Empreinte et sceau aussi exposés en en-têtes, comme le relevé de conformité.
  @Get('compliance/archival-snapshot')
  async archivalSnapshot(@Req() req: AuthedRequest, @Res({ passthrough: true }) res: Response): Promise<SealedSnapshot> {
    requirePlatform(req);
    const sealed = await this.svc.archivalSnapshot();
    res.setHeader('X-Content-Digest', sealed.digest);
    if (sealed.seal !== null) res.setHeader('X-Compliance-Seal', sealed.seal);
    return sealed;
  }

  // APERÇU LÉGER : l'index scellé de l'export (catalogue), sans générer l'archive.
  @Get('compliance/archive-export/index')
  archiveIndex(@Req() req: AuthedRequest): Promise<Record<string, unknown>> {
    requirePlatform(req);
    return this.svc.archiveIndex();
  }

  // EXPORT du coffre (tar.gz) : relevés scellés + snapshot, prêt pour le runner
  // de vérification en lot (verify-archive-batch.sh). Flux binaire.
  @Get('compliance/archive-export')
  @Header('Content-Type', 'application/gzip')
  async archiveExport(@Req() req: AuthedRequest, @Res({ passthrough: true }) res: Response): Promise<StreamableFile> {
    requirePlatform(req);
    const { gz, filename } = await this.svc.archiveExport(req.auth.sub);
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return new StreamableFile(gz);
  }

  // Piste d'audit : historique des exports produits (qui a extrait quoi et quand).
  @Get('compliance/archive-export/history')
  exportHistory(@Req() req: AuthedRequest): Promise<ExportLogRow[]> {
    requirePlatform(req);
    return this.svc.exportHistory();
  }

  // Historique des ancrages de la tête (à la demande + planifiés, aboutis ou non).
  @Get('compliance/export-log/anchors')
  anchorHistory(@Req() req: AuthedRequest): Promise<AnchorLogRow[]> {
    requirePlatform(req);
    return this.svc.anchorHistory();
  }

  // Vérifie le registre CHAÎNÉ des exports (détecte altération/insertion/omission).
  @Get('compliance/export-log/verify')
  verifyExportLog(@Req() req: AuthedRequest): Promise<ChainVerifyResult> {
    requirePlatform(req);
    return this.svc.verifyExportLog();
  }

  // Tête de chaîne scellée + horodatée (RFC 3161) : à ancrer auprès d'un tiers.
  @Get('compliance/export-log/head')
  exportLogHead(@Req() req: AuthedRequest): Promise<ExportLogHeadSeal> {
    requirePlatform(req);
    return this.svc.exportLogHead();
  }

  // POSTURE de conformité (lecture seule) : intégrité + scellement/horodatage de
  // la tête + fraîcheur de l'ancrage, agrégés en un verdict unique pour RSSI/audit.
  @Get('compliance/posture')
  compliancePosture(@Req() req: AuthedRequest): Promise<PostureReport> {
    requirePlatform(req);
    return this.svc.compliancePosture();
  }

  // SANTÉ OPÉRATIONNELLE (capstone, lecture seule) : les trois fronts de
  // supervision (ancrage, CTI, SLA) agrégés en un verdict unique pour l'exploitant.
  @Get('health/posture')
  platformHealth(@Req() req: AuthedRequest): Promise<HealthReport> {
    requirePlatform(req);
    return this.svc.platformHealth();
  }

  // ANCRAGE de la tête : scelle + horodate + archive la tête dans le coffre WORM.
  // Rend la garantie anti-réécriture effective (tête passée opposable). Dégradation
  // honnête : archived=false si coffre non configuré. À planifier (CronJob).
  @Post('compliance/export-log/anchor')
  @HttpCode(HttpStatus.OK)
  anchorHead(@Req() req: AuthedRequest): Promise<AnchorResult> {
    requirePlatform(req);
    return this.svc.anchorHead();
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
