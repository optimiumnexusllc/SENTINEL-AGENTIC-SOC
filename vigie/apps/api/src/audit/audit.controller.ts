import { Controller, ForbiddenException, Get, Header, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext } from '../auth/auth.guard';
import { DbService } from '../db/db.service';
import { parseAuditLimit } from './audit-query';
import { auditToCsv } from './audit-csv';

type AuthedRequest = Request & { auth: AuthContext };

const ADMIN_ROLE = 'admin';

interface AuditDbRow {
  at: Date;
  actor: string;
  action: string;
  target: string | null;
  detail: unknown;
}

interface AuditEntry {
  at: string;
  actor: string;
  action: string;
  target: string | null;
  detail: unknown;
}

const AUDIT_SELECT = `SELECT at, actor, action, target, detail FROM audit_log`;

/**
 * Lecture de la PISTE D'AUDIT du tenant (qui a fait quoi, quand). audit_log est
 * tenant-scopée (RLS) et append-only : un admin de l'organisation consulte sa
 * propre activité (recalcul de priorités, acceptations de risque, actions SOAR…),
 * jamais celle d'un autre tenant. Réservé au rôle admin (donnée d'activité
 * sensible). Filtre optionnel par action ; pagination bornée (défaut 50, max 200).
 */
@Controller('audit')
export class AuditController {
  constructor(private readonly db: DbService) {}

  @Get()
  list(
    @Req() req: AuthedRequest,
    @Query('limit') limitRaw?: string,
    @Query('action') action?: string,
  ): Promise<AuditEntry[]> {
    return this.query(req, limitRaw, action);
  }

  // Même lecture, export CSV (RFC 4180) à remettre à un auditeur.
  @Get('export.csv')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="piste-audit-vigie.csv"')
  async exportCsv(
    @Req() req: AuthedRequest,
    @Query('limit') limitRaw?: string,
    @Query('action') action?: string,
  ): Promise<string> {
    return auditToCsv(await this.query(req, limitRaw, action));
  }

  private query(req: AuthedRequest, limitRaw?: string, action?: string): Promise<AuditEntry[]> {
    if (!req.auth.roles.includes(ADMIN_ROLE)) throw new ForbiddenException(`rôle '${ADMIN_ROLE}' requis`);
    const limit = parseAuditLimit(limitRaw);
    const filterAction = typeof action === 'string' && action.length > 0 ? action : null;
    return this.db.withTenantRead(req.auth.tenant, async (c) => {
      const sql =
        filterAction === null
          ? `${AUDIT_SELECT} ORDER BY at DESC LIMIT $1`
          : `${AUDIT_SELECT} WHERE action = $2 ORDER BY at DESC LIMIT $1`;
      const params = filterAction === null ? [limit] : [limit, filterAction];
      const rows = (await c.query<AuditDbRow>(sql, params)).rows;
      return rows.map((r) => ({
        at: r.at.toISOString(),
        actor: r.actor,
        action: r.action,
        target: r.target,
        detail: r.detail,
      }));
    });
  }
}
