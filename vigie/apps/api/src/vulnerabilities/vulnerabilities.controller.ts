import { Controller, ForbiddenException, Get, HttpCode, HttpStatus, Post, Query, Req } from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext } from '../auth/auth.guard';
import { DbService } from '../db/db.service';
import { priorityScore, SLA_DAYS, type Criticality, type Exposure } from '../content/priority';
import { isCtiStale } from '../cti/cti-freshness';
import { summarizeSla, type SlaRow, type SlaSummary } from './sla';

type AuthedRequest = Request & { auth: AuthContext };

interface VulnRow {
  id: string;
  cve: string | null;
  cvss: number | null;
  score: number | null;
  band: string | null;
  state: string;
  kev: boolean;
  sla_due: Date | null;
  component: string | null;
}

interface RescoreRow {
  id: string;
  cve: string | null;
  cvss: string | null;
  band: string | null;
  criticality: Criticality | null;
  exposure: Exposure | null;
  active: boolean | null;
}

const LIST = `
  SELECT v.id, v.cve, v.cvss, v.score, v.band, v.state, v.kev, v.sla_due, a.hostname AS component
  FROM vulnerability v LEFT JOIN asset a ON a.id = v.asset_id`;
const RESCORE_SELECT = `
  SELECT v.id, v.cve, v.cvss, v.band, a.criticality, a.exposure, a.active
  FROM vulnerability v LEFT JOIN asset a ON a.id = v.asset_id`;
const RESPONDER_ROLE = 'responder';
const SLA_SELECT = `SELECT sla_due, state, band FROM vulnerability`;

interface SlaDbRow {
  sla_due: Date | null;
  state: string;
  band: string | null;
}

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

  /**
   * Résumé SLA de remédiation du tenant (lecture seule, RLS) : nombre de
   * vulnérabilités ouvertes, en dépassement, proches de l'échéance, ventilées par
   * bande. Horodatage figé → classification déterministe. Agrégation pure (sla.ts).
   */
  @Get('sla')
  sla(@Req() req: AuthedRequest): Promise<SlaSummary> {
    const nowMs = Date.now();
    return this.db.withTenantRead(req.auth.tenant, async (c) => {
      const rows = (await c.query<SlaDbRow>(SLA_SELECT)).rows;
      const asRows: SlaRow[] = rows.map((r) => ({
        sla_due: r.sla_due === null ? null : r.sla_due.toISOString(),
        state: r.state,
        band: r.band,
      }));
      return summarizeSla(asRows, nowMs);
    });
  }

  /**
   * Recalcule la priorité des vulnérabilités du tenant avec le CTI courant
   * (KEV/exploité/EPSS) et l'actif. Écriture tenant-scopée (RLS), auditée.
   */
  @Post('recompute')
  @HttpCode(HttpStatus.OK)
  async recompute(
    @Req() req: AuthedRequest,
  ): Promise<{ recomputed: number; changed: number; stale_cti: number }> {
    if (!req.auth.roles.includes(RESPONDER_ROLE)) throw new ForbiddenException(`rôle '${RESPONDER_ROLE}' requis`);
    const tenant = req.auth.tenant;
    // Horodatage figé pour tout le recompute : la péremption est déterministe
    // (toutes les CVE évaluées contre le même instant).
    const nowMs = Date.now();
    return this.db.withTenant(tenant, async (c) => {
      const rows = (await c.query<RescoreRow>(RESCORE_SELECT)).rows;
      const totals = await rows.reduce<Promise<{ recomputed: number; changed: number; stale_cti: number }>>(
        async (prev, v) => {
          const acc = await prev;
          const cti = v.cve
            ? (await c.query<{ kev: boolean; exploited: boolean; epss: string | null; updated_at: Date }>(
                'SELECT kev, exploited, epss, updated_at FROM cti_signal WHERE cve = $1',
                [v.cve],
              )).rows[0]
            : undefined;
          const { score, band } = priorityScore({
            cvss: v.cvss != null ? Number(v.cvss) : null,
            kev: cti?.kev ?? false,
            exploited: cti?.exploited ?? false,
            epss: cti?.epss != null ? Number(cti.epss) : null,
            criticality: v.criticality ?? undefined,
            exposure: v.exposure ?? undefined,
            componentActive: v.active ?? undefined,
          });
          // Le score garde le signal (un KEV vrai le reste probablement) ; on
          // COMPTE les priorités reposant sur un renseignement périmé pour le
          // signaler honnêtement, sans altérer le score en silence.
          const stale = cti !== undefined && isCtiStale(cti.updated_at.toISOString(), nowMs);
          await c.query(
            `UPDATE vulnerability SET score = $1, band = $2, kev = $3, epss = $4,
               sla_due = now() + make_interval(days => $5) WHERE id = $6`,
            [score, band, cti?.kev ?? false, cti?.epss != null ? Number(cti.epss) : null, SLA_DAYS[band], v.id],
          );
          return {
            recomputed: acc.recomputed + 1,
            changed: acc.changed + (band !== v.band ? 1 : 0),
            stale_cti: acc.stale_cti + (stale ? 1 : 0),
          };
        },
        Promise.resolve({ recomputed: 0, changed: 0, stale_cti: 0 }),
      );
      await c.query(
        `INSERT INTO audit_log (tenant_id, actor, action, target, detail) VALUES ($1, $2, 'vuln_recompute', 'vulnerability', $3::jsonb)`,
        [tenant, req.auth.sub, JSON.stringify(totals)],
      );
      return totals;
    });
  }
}
