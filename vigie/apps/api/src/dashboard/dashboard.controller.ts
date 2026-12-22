import { Controller, Get, Req } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext } from '../auth/auth.guard';
import { DashboardService, type DashboardSummary } from './dashboard.service';

type AuthedRequest = Request & { auth: AuthContext };

@Controller('dashboard')
export class DashboardController {
  constructor(private readonly svc: DashboardService) {}

  @Get('summary')
  summary(@Req() req: AuthedRequest): Promise<DashboardSummary> {
    return this.svc.summary(req.auth.tenant);
  }
}
