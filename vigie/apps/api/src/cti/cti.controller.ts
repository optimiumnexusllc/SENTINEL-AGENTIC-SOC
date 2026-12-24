import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext } from '../auth/auth.guard';
import { CtiService, type CtiSignalView } from './cti.service';

type AuthedRequest = Request & { auth: AuthContext };
const CTI_ROLE = 'cti';

@Controller('cti')
export class CtiController {
  constructor(private readonly svc: CtiService) {}

  @Post()
  @HttpCode(HttpStatus.OK)
  async upsert(@Req() req: AuthedRequest, @Body() body: Record<string, unknown>): Promise<{ ok: true }> {
    // Écriture CTI = flux privilégié (global, inter-tenant) : rôle 'cti' requis.
    if (!req.auth.roles.includes(CTI_ROLE)) throw new ForbiddenException(`rôle '${CTI_ROLE}' requis`);
    const cve = typeof body?.cve === 'string' && body.cve.trim().length > 0 ? body.cve : null;
    if (!cve) throw new BadRequestException("champ 'cve' requis");
    await this.svc.upsert({
      cve,
      kev: body?.kev === true,
      exploited: body?.exploited === true,
      epss: typeof body?.epss === 'number' ? body.epss : null,
    });
    return { ok: true };
  }

  @Get(':cve')
  get(@Param('cve') cve: string): Promise<CtiSignalView> {
    return this.svc.get(cve);
  }
}
