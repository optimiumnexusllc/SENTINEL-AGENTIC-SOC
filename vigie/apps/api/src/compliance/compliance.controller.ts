import { Controller, ForbiddenException, Get, Header, Post, Req, Res, ServiceUnavailableException, StreamableFile } from '@nestjs/common';
import type { Request, Response } from 'express';
import type { AuthContext } from '../auth/auth.guard';
import { ComplianceService, type ComplianceMatrix, type IssuanceReceipt } from './compliance.service';
import type { Seal } from './seal';
import { nis2MeasuresCoverage } from './nis2-measures';
import { doraMeasuresCoverage } from './dora-measures';
import { craMeasuresCoverage } from './cra-measures';
import type { FrameworkCoverage } from './measures-coverage';
import { frameworksSummary, type FrameworksSummary } from './frameworks-summary';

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

  // Couverture des mesures de gestion des risques NIS2 (art. 21.2) par les contrôles de la
  // plateforme — capacité produit (statique), réservée à l'administrateur / la plateforme.
  @Get('nis2-measures')
  nis2Measures(@Req() req: AuthedRequest): FrameworkCoverage {
    requireComplianceRead(req);
    return nis2MeasuresCoverage();
  }

  // Couverture des exigences DORA (chap. II, gestion du risque TIC) — capacité produit
  // (statique), pertinente pour les entités financières. Réservée admin/plateforme.
  @Get('dora-measures')
  doraMeasures(@Req() req: AuthedRequest): FrameworkCoverage {
    requireComplianceRead(req);
    return doraMeasuresCoverage();
  }

  // Couverture des exigences essentielles CRA (Annexe I) par les contrôles du produit —
  // capacité produit (statique). Réservée admin/plateforme.
  @Get('cra-measures')
  craMeasures(@Req() req: AuthedRequest): FrameworkCoverage {
    requireComplianceRead(req);
    return craMeasuresCoverage();
  }

  // Synthèse multi-cadres (NIS2 + DORA + CRA) : taux par cadre, total consolidé et mesures
  // partielles à combler en priorité. Capacité produit (statique). Réservée admin/plateforme.
  @Get('frameworks-summary')
  frameworksSummary(@Req() req: AuthedRequest): FrameworksSummary {
    requireComplianceRead(req);
    return frameworksSummary();
  }

  // Relevé PDF scellé ; l'empreinte et le sceau sont aussi en en-têtes.
  @Get('report.pdf')
  @Header('Content-Type', 'application/pdf')
  @Header('Content-Disposition', 'attachment; filename="releve-conformite-vigie.pdf"')
  async report(@Req() req: AuthedRequest, @Res({ passthrough: true }) res: Response): Promise<StreamableFile> {
    const { pdf, seal } = await this.svc.report(requireComplianceRead(req));
    res.setHeader('X-Content-Digest', `sha256:${seal.digest}`);
    res.setHeader('X-Compliance-Seal', seal.signed && seal.seal ? seal.seal : 'unsigned');
    return new StreamableFile(pdf); // flux binaire brut (pas de sérialisation JSON)
  }

  // Sceau du relevé courant (pour vérifier une archive sans la re-télécharger).
  @Get('seal')
  seal(@Req() req: AuthedRequest): Promise<Seal> {
    return this.svc.seal(requireComplianceRead(req));
  }

  // ÉMET un relevé et enregistre une trace append-only (preuve d'émission).
  @Post('issue')
  issue(@Req() req: AuthedRequest): Promise<IssuanceReceipt> {
    return this.svc.issue(requireComplianceRead(req), req.auth.sub);
  }

  // Registre des relevés émis pour le tenant (append-only, plus récents d'abord).
  @Get('issuances')
  issuances(@Req() req: AuthedRequest): Promise<IssuanceReceipt[]> {
    return this.svc.issuances(requireComplianceRead(req));
  }

  // Requête d'horodatage RFC 3161 (DER) à soumettre à une TSA pour dater le relevé.
  @Get('report.tsq')
  @Header('Content-Type', 'application/timestamp-query')
  @Header('Content-Disposition', 'attachment; filename="releve-conformite-vigie.tsq"')
  async timestampQuery(@Req() req: AuthedRequest): Promise<StreamableFile> {
    const tsq = await this.svc.timestampQuery(requireComplianceRead(req));
    return new StreamableFile(tsq);
  }

  // Jeton d'horodatage RFC 3161 (TimeStampResp) obtenu auprès de la TSA configurée.
  @Get('report.tsr')
  @Header('Content-Type', 'application/timestamp-reply')
  @Header('Content-Disposition', 'attachment; filename="releve-conformite-vigie.tsr"')
  async timestampToken(@Req() req: AuthedRequest): Promise<StreamableFile> {
    const tsr = await this.svc.timestampToken(requireComplianceRead(req));
    if (!tsr) throw new ServiceUnavailableException('horodatage indisponible (TSA non configurée ou injoignable)');
    return new StreamableFile(tsr);
  }
}
