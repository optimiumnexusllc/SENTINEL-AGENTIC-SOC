import {
  BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, Req,
} from '@nestjs/common';
import type { Request } from 'express';
import type { DatabaseError } from 'pg';
import type { AuthContext } from '../auth/auth.guard';
import { DbService } from '../db/db.service';

type AuthedRequest = Request & { auth: AuthContext };

interface AssetRow {
  id: string;
  hostname: string | null;
  ip: string | null;
  criticality: string;
  exposure: string;
  active: boolean;
}

interface CreateAssetDto {
  hostname?: string;
  criticality?: string;
  exposure?: string;
}

const COLS = 'id, hostname, ip::text AS ip, criticality, exposure, active';
// PostgreSQL 22P02 = invalid_text_representation (ex. un :id qui n'est pas un UUID).
const INVALID_TEXT = '22P02';

function isPgError(e: unknown, code: string): boolean {
  return typeof e === 'object' && e !== null && (e as DatabaseError).code === code;
}

@Controller('assets')
export class AssetsController {
  constructor(private readonly db: DbService) {}

  @Get()
  list(@Req() req: AuthedRequest): Promise<AssetRow[]> {
    return this.db.withTenantRead(req.auth.tenant, async (c) =>
      (await c.query<AssetRow>(`SELECT ${COLS} FROM asset ORDER BY hostname`)).rows,
    );
  }

  @Get(':id')
  async one(@Req() req: AuthedRequest, @Param('id') id: string): Promise<AssetRow> {
    let rows: AssetRow[];
    try {
      rows = await this.db.withTenantRead(req.auth.tenant, async (c) =>
        (await c.query<AssetRow>(`SELECT ${COLS} FROM asset WHERE id = $1`, [id])).rows,
      );
    } catch (e) {
      // Un id mal formé n'existe pas pour ce tenant -> 404 (jamais 403).
      if (isPgError(e, INVALID_TEXT)) throw new NotFoundException('actif introuvable');
      throw e;
    }
    // RLS : un id d'un autre tenant renvoie 0 ligne -> 404, pas 403 (pas de fuite d'existence).
    if (rows.length === 0) throw new NotFoundException('actif introuvable');
    return rows[0];
  }

  @Post()
  create(@Req() req: AuthedRequest, @Body() body: CreateAssetDto): Promise<AssetRow> {
    const hostname = typeof body?.hostname === 'string' ? body.hostname : null;
    const criticality = typeof body?.criticality === 'string' ? body.criticality : 'moyenne';
    const exposure = typeof body?.exposure === 'string' ? body.exposure : 'interne-etendu';
    if (hostname === null) throw new BadRequestException('hostname requis');
    return this.db.withTenant(req.auth.tenant, async (c) =>
      (await c.query<AssetRow>(
        `INSERT INTO asset (tenant_id, hostname, criticality, exposure)
         VALUES ($1, $2, $3, $4) RETURNING ${COLS}`,
        [req.auth.tenant, hostname, criticality, exposure],
      )).rows[0],
    );
  }
}
