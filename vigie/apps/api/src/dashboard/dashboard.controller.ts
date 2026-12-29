import { Controller, Get, Req } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext } from '../auth/auth.guard';
import { DashboardService, type DashboardSummary } from './dashboard.service';
import type { Worklist } from './worklist';
import type { Scorecard } from './scorecard';
import type { ExecutiveReport } from './report';
import type { DetectionsView } from './detections';

type AuthedRequest = Request & { auth: AuthContext };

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

  // Détections d'origine SENTINEL (incidents corrélés), avec technique ATT&CK et IP.
  @Get('detections')
  detections(@Req() req: AuthedRequest): Promise<DetectionsView> {
    return this.svc.detections(req.auth.tenant);
  }
}
