import { Controller, Get, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext } from '../auth/auth.guard';
import { DbService } from '../db/db.service';

type AuthedRequest = Request & { auth: AuthContext };

interface VulnRow {
  id: string;
  cve: string | null;
  cvss: number | null;
  score: number | null;
  band: string | null;
  state: string;
}

const LIST = 'SELECT id, cve, cvss, score, band, state FROM vulnerability';

@Controller('vulnerabilities')
export class VulnerabilitiesController {
  constructor(private readonly db: DbService) {}

  @Get()
  list(@Req() req: AuthedRequest, @Query('band') band?: string): Promise<VulnRow[]> {
    return this.db.withTenantRead(req.auth.tenant, async (c) => {
      if (band) {
        return (await c.query<VulnRow>(`${LIST} WHERE band = $1 ORDER BY score DESC`, [band])).rows;
      }
      return (await c.query<VulnRow>(`${LIST} ORDER BY score DESC`)).rows;
    });
  }
}
