import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext } from '../auth/auth.guard';
import { AdminService, type AgentView, type TenantProfile } from './admin.service';

type AuthedRequest = Request & { auth: AuthContext };

const ADMIN_ROLE = 'admin';

function requireAdmin(req: AuthedRequest): string {
  if (!req.auth.roles.includes(ADMIN_ROLE)) {
    throw new ForbiddenException(`rôle '${ADMIN_ROLE}' requis`);
  }
  return req.auth.tenant;
}

function asString(value: unknown): string | null {
  return typeof value === 'string' && value.trim().length > 0 ? value : null;
}

function asBool(value: unknown, field: string): boolean {
  if (typeof value !== 'boolean') throw new BadRequestException(`champ '${field}' booléen requis`);
  return value;
}

@Controller('admin')
export class AdminController {
  constructor(private readonly svc: AdminService) {}

  @Post('agents')
  @HttpCode(HttpStatus.CREATED)
  enroll(@Req() req: AuthedRequest, @Body() body: Record<string, unknown>): Promise<{ status: string; agent_id: string; asset_id: string | null }> {
    const tenant = requireAdmin(req);
    const agentId = asString(body?.agent_id);
    if (!agentId) throw new BadRequestException("champ 'agent_id' (chaîne non vide) requis");
    // tenant JAMAIS lu du corps : il vient du jeton de l'administrateur.
    return this.svc.enroll(tenant, { agentId, assetId: asString(body?.asset_id) });
  }

  @Get('agents')
  listAgents(@Req() req: AuthedRequest): Promise<AgentView[]> {
    return this.svc.listAgents(requireAdmin(req));
  }

  @Get('profile')
  getProfile(@Req() req: AuthedRequest): Promise<TenantProfile> {
    return this.svc.getProfile(requireAdmin(req));
  }

  @Put('profile')
  setProfile(@Req() req: AuthedRequest, @Body() body: Record<string, unknown>): Promise<TenantProfile> {
    const tenant = requireAdmin(req);
    return this.svc.setProfile(tenant, {
      is_manufacturer: asBool(body?.is_manufacturer, 'is_manufacturer'),
      is_essential_entity: asBool(body?.is_essential_entity, 'is_essential_entity'),
      is_financial_entity: asBool(body?.is_financial_entity, 'is_financial_entity'),
    });
  }
}
