import {
  ConflictException,
  Controller,
  ForbiddenException,
  Get,
  NotFoundException,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext } from '../auth/auth.guard';
import { SoarService, type ActionRow, type RunRow } from './soar.service';
import type { PendingApproval, PendingApprovalsSummary } from './pending-approvals';

type AuthedRequest = Request & { auth: AuthContext };
const RESPONDER_ROLE = 'responder';

@Controller('playbook-runs')
export class SoarController {
  constructor(private readonly svc: SoarService) {}

  @Get()
  list(@Req() req: AuthedRequest): Promise<RunRow[]> {
    return this.svc.listRuns(req.auth.tenant);
  }

  // Route LITTERALE declaree avant ':id' : Nest la fait matcher en premier, sinon
  // 'pending-approvals' serait capture comme un id de run.
  @Get('pending-approvals')
  pending(@Req() req: AuthedRequest): Promise<{ items: PendingApproval[]; summary: PendingApprovalsSummary }> {
    return this.svc.pendingApprovals(req.auth.tenant);
  }

  @Get(':id')
  async get(@Req() req: AuthedRequest, @Param('id') id: string): Promise<{ run: RunRow; actions: ActionRow[] }> {
    const r = await this.svc.getRun(req.auth.tenant, id);
    if (!r) throw new NotFoundException('run introuvable'); // absent ou hors tenant (RLS)
    return r;
  }

  @Post(':id/actions/:actionId/approve')
  approve(@Req() req: AuthedRequest, @Param('id') id: string, @Param('actionId') actionId: string): Promise<ActionRow> {
    return this.decide(req, id, actionId, true);
  }

  @Post(':id/actions/:actionId/reject')
  reject(@Req() req: AuthedRequest, @Param('id') id: string, @Param('actionId') actionId: string): Promise<ActionRow> {
    return this.decide(req, id, actionId, false);
  }

  private async decide(req: AuthedRequest, runId: string, actionId: string, approve: boolean): Promise<ActionRow> {
    // Action à effet = décision humaine (4-eyes) : rôle 'responder' requis.
    if (!req.auth.roles.includes(RESPONDER_ROLE)) {
      throw new ForbiddenException(`rôle '${RESPONDER_ROLE}' requis`);
    }
    const res = await this.svc.decideAction(req.auth.tenant, runId, actionId, approve, req.auth.sub);
    if (res.status === 'not_found') throw new NotFoundException('action introuvable');
    if (res.status === 'blocked') throw new ConflictException('action bloquée : non approuvable');
    if (res.status === 'already') throw new ConflictException('action déjà décidée');
    if (!res.action) throw new NotFoundException('action introuvable');
    return res.action;
  }
}
