import { Controller, ForbiddenException, Get, HttpCode, HttpStatus, NotFoundException, Param, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext } from '../auth/auth.guard';
import { DashboardService, type DashboardSummary, type ReportSnapshotMeta, type ReportSealVerification } from './dashboard.service';
import type { Worklist } from './worklist';
import type { Scorecard } from './scorecard';
import { previousMonthPeriod, type ExecutiveReport } from './report';
import type { DetectionsView } from './detections';
import type { ScoreTrend } from './trend';
import type { AttackPersistence } from './attack-persistence';
import type { AttackBreadth } from './attack-breadth';

type AuthedRequest = Request & { auth: AuthContext };

const PLATFORM_ROLE = 'platform';
const PERIOD_LENGTH = 7; // 'YYYY-MM'
const DASH_INDEX = 4;
const MONTH_START = 5;
const MONTHS = 12;
const MONTH_MIN = 1;

// Valide une période 'YYYY-MM' sans regex : 7 caractères, année numérique, mois 01-12.
function validPeriod(value: string): boolean {
  if (value.length !== PERIOD_LENGTH || value[DASH_INDEX] !== '-') return false;
  const year = Number(value.slice(0, DASH_INDEX));
  const month = Number(value.slice(MONTH_START, PERIOD_LENGTH));
  return Number.isInteger(year) && Number.isInteger(month) && month >= MONTH_MIN && month <= MONTHS;
}

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly svc: DashboardService) {}

  @Get('summary')
  summary(@Req() req: AuthedRequest): Promise<DashboardSummary> {
    return this.svc.summary(req.auth.tenant);
  }

  @Get('worklist')
  worklist(@Req() req: AuthedRequest): Promise<Worklist> {
    return this.svc.worklist(req.auth.tenant);
  }

  @Get('scorecard')
  scorecard(@Req() req: AuthedRequest): Promise<Scorecard> {
    return this.svc.scorecard(req.auth.tenant);
  }

  @Get('report')
  report(@Req() req: AuthedRequest): Promise<ExecutiveReport> {
    return this.svc.report(req.auth.tenant);
  }

  // Tendance de la note : score courant vs dernier instantané mensuel scellé.
  @Get('trend')
  trend(@Req() req: AuthedRequest): Promise<ScoreTrend> {
    return this.svc.scoreTrend(req.auth.tenant);
  }

  // Détections d'origine SENTINEL (incidents corrélés), avec technique ATT&CK et IP.
  @Get('detections')
  detections(@Req() req: AuthedRequest): Promise<DetectionsView> {
    return this.svc.detections(req.auth.tenant);
  }

  // Chaînes d'attaque persistantes (campagnes soutenues encore actives) — vue analyste.
  @Get('attack-persistence')
  attackPersistence(@Req() req: AuthedRequest): Promise<AttackPersistence> {
    return this.svc.attackPersistence(req.auth.tenant);
  }

  @Get('attack-breadth')
  attackBreadth(@Req() req: AuthedRequest): Promise<AttackBreadth> {
    return this.svc.attackBreadth(req.auth.tenant);
  }

  // Historique des instantanés mensuels du rapport exécutif (métadonnées).
  @Get('report/snapshots')
  snapshots(@Req() req: AuthedRequest): Promise<ReportSnapshotMeta[]> {
    return this.svc.listSnapshots(req.auth.tenant);
  }

  // Rapport exécutif figé d'une période 'YYYY-MM' (404 si absent).
  @Get('report/snapshots/:period')
  async snapshot(@Req() req: AuthedRequest, @Param('period') period: string): Promise<ExecutiveReport> {
    if (!validPeriod(period)) throw new NotFoundException('période invalide');
    const report = await this.svc.getSnapshot(req.auth.tenant, period);
    if (report === null) throw new NotFoundException('aucun instantané pour cette période');
    return report;
  }

  // Vérifie le sceau d'un instantané (recalcul du condensat canonique vs scellé).
  @Get('report/snapshots/:period/verify')
  async verifySnapshot(@Req() req: AuthedRequest, @Param('period') period: string): Promise<ReportSealVerification> {
    if (!validPeriod(period)) throw new NotFoundException('période invalide');
    const result = await this.svc.verifySnapshot(req.auth.tenant, period);
    if (result === null) throw new NotFoundException('aucun instantané pour cette période');
    return result;
  }

  // Génère l'instantané mensuel pour TOUS les tenants actifs (plateforme/CronJob).
  // Période par défaut : le mois précédent (gèle le mois qui vient de se clore).
  @Post('report/snapshot-all')
  @HttpCode(HttpStatus.OK)
  snapshotAll(@Req() req: AuthedRequest, @Query('period') period?: string): Promise<{ period: string; created: number; skipped: number }> {
    if (!req.auth.roles.includes(PLATFORM_ROLE)) throw new ForbiddenException(`rôle ${PLATFORM_ROLE} requis`);
    const target = period !== undefined && validPeriod(period) ? period : previousMonthPeriod(Date.now());
    return this.svc.snapshotAll(target);
  }
}
