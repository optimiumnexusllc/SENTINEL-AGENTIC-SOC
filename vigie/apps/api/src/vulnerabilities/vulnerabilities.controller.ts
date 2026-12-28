import {
  BadRequestException,
  Body,
  Controller,
  ForbiddenException,
  Get,
  HttpCode,
  HttpStatus,
  NotFoundException,
  Param,
  Post,
  Query,
  Req,
} from '@nestjs/common';
import type { Request } from 'express';
import type { AuthContext } from '../auth/auth.guard';
import { DbService } from '../db/db.service';
import { priorityScore, SLA_DAYS, type Criticality, type Exposure } from '../content/priority';
import { isCtiStale } from '../cti/cti-freshness';
import { summarizeSla, type SlaRow, type SlaSummary } from './sla';
import { parseAccept, acceptanceStatus, type AcceptanceStatus } from './accept';
import { summarizeRemediation, parseAssignee, type RemediationRow, type RemediationSummary } from './remediation';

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
const SLA_SELECT = `SELECT sla_due, state, band, accepted_until FROM vulnerability`;

interface SlaDbRow {
  sla_due: Date | null;
  state: string;
  band: string | null;
  accepted_until: Date | null;
}

const ACCEPTED_SELECT = `
  SELECT v.id, v.cve, a.hostname AS component, v.accepted_reason, v.accepted_by,
         v.accepted_at, v.accepted_until
    FROM vulnerability v
    LEFT JOIN asset a ON a.id = v.asset_id
   WHERE v.state = 'accepted' AND v.accepted_until IS NOT NULL
   ORDER BY v.accepted_until ASC`;

interface AcceptedDbRow {
  id: string;
  cve: string | null;
  component: string | null;
  accepted_reason: string | null;
  accepted_by: string | null;
  accepted_at: Date | null;
  accepted_until: Date;
}

interface AcceptedRow {
  id: string;
  cve: string | null;
  component: string | null;
  accepted_reason: string | null;
  accepted_by: string | null;
  accepted_at: string | null;
  accepted_until: string;
  status: AcceptanceStatus;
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
        accepted_until: r.accepted_until === null ? null : r.accepted_until.toISOString(),
      }));
      return summarizeSla(asRows, nowMs);
    });
  }

  /**
   * Métriques de REMÉDIATION du tenant (MTTR, lecture seule, RLS). Avant :id.
   */
  @Get('remediation-metrics')
  remediationMetrics(@Req() req: AuthedRequest): Promise<RemediationSummary> {
    const nowMs = Date.now();
    return this.db.withTenantRead(req.auth.tenant, async (c) => {
      const rows = (
        await c.query<{ created_at: Date | null; fixed_at: Date | null; state: string; assigned_to: string | null }>(
          'SELECT created_at, fixed_at, state, assigned_to FROM vulnerability',
        )
      ).rows;
      const asRows: RemediationRow[] = rows.map((r) => ({
        created_at: r.created_at === null ? null : r.created_at.toISOString(),
        fixed_at: r.fixed_at === null ? null : r.fixed_at.toISOString(),
        state: r.state,
        assigned_to: r.assigned_to,
      }));
      return summarizeRemediation(asRows, nowMs);
    });
  }

  /**
   * ASSIGNATION d'une vulnérabilité à un responsable de remédiation (responder,
   * audité). Réassignable. RLS -> hors tenant = 404.
   */
  @Post(':id/assign')
  @HttpCode(HttpStatus.OK)
  async assign(
    @Req() req: AuthedRequest,
    @Param('id') id: string,
    @Body() body: { assignee?: unknown },
  ): Promise<{ id: string; assigned_to: string }> {
    if (!req.auth.roles.includes(RESPONDER_ROLE)) throw new ForbiddenException(`rôle '${RESPONDER_ROLE}' requis`);
    let assignee: string;
    try {
      assignee = parseAssignee(body?.assignee);
    } catch (e) {
      throw new BadRequestException((e as Error).message);
    }
    return this.db.withTenant(req.auth.tenant, async (c) => {
      const r = await c.query<{ cve: string | null }>(
        `UPDATE vulnerability SET assigned_to = $2 WHERE id = $1 RETURNING cve`,
        [id, assignee],
      );
      if (r.rowCount === 0) throw new NotFoundException('vulnérabilité introuvable');
      await c.query(
        `INSERT INTO audit_log (tenant_id, actor, action, target, detail)
         VALUES ($1, $2, 'vuln_assign', 'vulnerability', $3::jsonb)`,
        [req.auth.tenant, req.auth.sub, JSON.stringify({ id, cve: r.rows[0].cve, assignee })],
      );
      return { id, assigned_to: assignee };
    });
  }

  /**
   * REMÉDIATION (correction effective) d'une vulnérabilité (responder, audité).
   * Idempotent : le premier horodatage de correction fait foi (COALESCE), passe
   * l'état à 'resolved'. Nourrit le MTTR. RLS -> hors tenant = 404.
   */
  @Post(':id/remediate')
  @HttpCode(HttpStatus.OK)
  async remediate(@Req() req: AuthedRequest, @Param('id') id: string): Promise<{ id: string; remediated: boolean }> {
    if (!req.auth.roles.includes(RESPONDER_ROLE)) throw new ForbiddenException(`rôle '${RESPONDER_ROLE}' requis`);
    return this.db.withTenant(req.auth.tenant, async (c) => {
      const r = await c.query<{ cve: string | null }>(
        `UPDATE vulnerability
            SET fixed_at = COALESCE(fixed_at, now()), fixed_by = COALESCE(fixed_by, $2), state = 'resolved'
          WHERE id = $1
        RETURNING cve`,
        [id, req.auth.sub],
      );
      if (r.rowCount === 0) throw new NotFoundException('vulnérabilité introuvable');
      await c.query(
        `INSERT INTO audit_log (tenant_id, actor, action, target, detail)
         VALUES ($1, $2, 'vuln_remediate', 'vulnerability', $3::jsonb)`,
        [req.auth.tenant, req.auth.sub, JSON.stringify({ id, cve: r.rows[0].cve })],
      );
      return { id, remediated: true };
    });
  }

  /**
   * ACCEPTATION DE RISQUE d'une vulnérabilité (rôle responder). Décision à effet :
   * exige une justification et une échéance bornée (parseAccept). RLS : une
   * vulnérabilité hors tenant est invisible -> 404 (jamais de fuite d'existence).
   * À l'expiration de l'échéance, la vulnérabilité ré-entre dans le SLA.
   */
  @Post(':id/accept')
  @HttpCode(HttpStatus.OK)
  async accept(
    @Req() req: AuthedRequest,
    @Param('id') id: string,
    @Body() body: Record<string, unknown>,
  ): Promise<{ id: string; state: string; accepted_until: string }> {
    if (!req.auth.roles.includes(RESPONDER_ROLE)) throw new ForbiddenException(`rôle '${RESPONDER_ROLE}' requis`);
    const parsed = parseAccept(body, Date.now());
    if (!parsed.ok) throw new BadRequestException(parsed.error);
    return this.db.withTenant(req.auth.tenant, async (c) => {
      const r = await c.query(
        `UPDATE vulnerability
            SET state = 'accepted', accepted_reason = $1, accepted_until = $2,
                accepted_by = $3, accepted_at = now()
          WHERE id = $4
        RETURNING id`,
        [parsed.reason, parsed.until, req.auth.sub, id],
      );
      if (r.rowCount === 0) throw new NotFoundException('vulnérabilité introuvable');
      // Décision à effet -> journalisée dans la MÊME transaction (atomique).
      await c.query(
        `INSERT INTO audit_log (tenant_id, actor, action, target, detail)
         VALUES ($1, $2, 'risk_accept', 'vulnerability', $3::jsonb)`,
        [req.auth.tenant, req.auth.sub, JSON.stringify({ id, until: parsed.until, reason: parsed.reason })],
      );
      return { id, state: 'accepted', accepted_until: parsed.until };
    });
  }

  /**
   * REGISTRE des acceptations de risque du tenant (lecture seule, RLS) : qui a
   * accepté quoi, pourquoi, jusqu'à quand, avec le statut (active / proche de
   * l'expiration / expirée — ré-entrée au SLA). Pour un suivi responder/audit.
   */
  @Get('accepted')
  acceptedRegister(@Req() req: AuthedRequest): Promise<AcceptedRow[]> {
    const nowMs = Date.now();
    return this.db.withTenantRead(req.auth.tenant, async (c) => {
      const rows = (await c.query<AcceptedDbRow>(ACCEPTED_SELECT)).rows;
      return rows.map((r) => ({
        id: r.id,
        cve: r.cve,
        component: r.component,
        accepted_reason: r.accepted_reason,
        accepted_by: r.accepted_by,
        accepted_at: r.accepted_at === null ? null : r.accepted_at.toISOString(),
        accepted_until: r.accepted_until.toISOString(),
        status: acceptanceStatus(r.accepted_until.toISOString(), nowMs),
      }));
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
