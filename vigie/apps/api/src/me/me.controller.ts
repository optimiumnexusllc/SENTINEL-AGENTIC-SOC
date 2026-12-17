import { Controller, Get, Req } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext } from '../auth/auth.guard';

type AuthedRequest = Request & { auth: AuthContext };

@Controller('me')
export class MeController {
  @Get()
  me(@Req() req: AuthedRequest): AuthContext {
    return { sub: req.auth.sub, tenant: req.auth.tenant, roles: req.auth.roles };
  }
}
