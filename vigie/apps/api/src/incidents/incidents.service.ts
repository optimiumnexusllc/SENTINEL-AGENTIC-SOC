import { Injectable } from '@nestjs/common';
import { DbService } from '../db/db.service';
import { RegTimerClient } from '../regtimer/regtimer.client';
import type { IncidentFacts, RegAssessment, RegRegime, RegStepStatus } from '../regtimer/regtimer.types';
import { summarizeIncidentSla, type IncidentSlaSummary } from './incident-sla';
import { summarizeLifecycle, type LifecycleSummary } from './incident-lifecycle';
import { summarizeDeadlines, type DeadlineSummary } from './deadline-summary';

interface IncidentSlaDbRow {
  ack_due: Date | null;
  acknowledged_at: Date | null;
  status: string;
  severity: string | null;
}

interface LifecycleDbRow {
  aware_at: Date | null;
  acknowledged_at: Date | null;
  resolution_due: Date | null;
  resolved_at: Date | null;
  status: string;
  assigned_to: string | null;
}

export type BreachNature = 'confidentiality' | 'availability' | 'integrity' | null;

export interface IncidentRow {
  id: string;
  ref: string;
  severity: string;
  status: string;
  aware_at: Date | null;
  created_at: Date;
  personal_data: boolean;
  high_risk: boolean;
  breach_nature: BreachNature;
}

// Consigne de rédaction par nature d'atteinte (RGPD art. 4(12)). Guide l'analyste ;
// ne se substitue pas à l'appréciation juridique (cf. disclaimer du dossier).
const BREACH_GUIDANCE: Record<'confidentiality' | 'availability' | 'integrity', string> = {
  confidentiality:
    'Atteinte à la confidentialité (divulgation/exfiltration de données personnelles) : décrire les catégories de données exposées et les personnes concernées.',
  availability:
    'Atteinte à la disponibilité (destruction/chiffrement de données personnelles) : évaluer la perte irréversible et la possibilité de restauration depuis une sauvegarde saine.',
  integrity:
    'Atteinte à l’intégrité (altération de données personnelles) : évaluer l’exactitude compromise et les décisions prises sur des données falsifiées.',
};

interface ProfileRow {
  is_manufacturer: boolean;
  is_essential_entity: boolean;
  is_financial_entity: boolean;
}

export interface NotificationDossier {
  incident_ref: string;
  aware_at: string;
  assessed_at: string;
  severity: string | null;
  applicable_count: number;
  regimes: RegRegime[];
  profile_declared: boolean;
  breach_nature: BreachNature;
  breach_guidance: string | null;
  disclaimer: string;
}

export interface PendingDeadline {
  incident_ref: string;
  regime_id: string;
  regime_label: string;
  regime_ref: string;
  step: string;
  description: string;
  deadline: string | null;
  state: RegStepStatus['state'];
  remaining_h?: number;
}

export interface OpenDeadlines {
  generated_at: string;
  open_incidents: number;
  pending: PendingDeadline[];
  summary: DeadlineSummary;
}

// Un incident « grave » au sens CRA/NIS2/DORA : bandes de sévérité hautes (§10).
const SEVERE_BANDS = new Set(['S1', 'S2']);

// Étapes à faire remonter dans « échéances en cours » (le conditionnel n'est pas
// un compte à rebours actif). Ordre d'urgence par position dans STATE_ORDER.
const ACTIVE_STATES = new Set<RegStepStatus['state']>(['overdue', 'due_soon', 'upcoming']);
const STATE_ORDER: readonly RegStepStatus['state'][] = ['overdue', 'due_soon', 'upcoming', 'conditional'];
const MAX_OPEN_ASSESSED = 50; // borne le nombre d'appels regtimer par requête

const SELECT_INCIDENT =
  `SELECT id, ref, severity, status, aware_at, created_at, personal_data, high_risk, breach_nature
   FROM incident WHERE id = $1`;
const SELECT_OPEN_INCIDENTS =
  `SELECT id, ref, severity, status, aware_at, created_at, personal_data, high_risk
   FROM incident WHERE status <> 'closed' ORDER BY created_at DESC LIMIT $1`;
const SELECT_PROFILE =
  `SELECT is_manufacturer, is_essential_entity, is_financial_entity
   FROM tenant_profile LIMIT 1`; // RLS => au plus la ligne du tenant courant

/**
 * Incidents du tenant + dossier de notification réglementaire. Tenant-scopé :
 * l'incident et le profil se lisent sous RLS (withTenant). Hors tenant, la RLS
 * ne renvoie aucune ligne => dossier null => 404 (CLAUDE.md §2).
 */
@Injectable()
export class IncidentsService {
  constructor(
    private readonly db: DbService,
    private readonly regtimer: RegTimerClient,
  ) {}

  list(tenant: string): Promise<IncidentRow[]> {
    return this.db.withTenantRead(tenant, async (c) =>
      (
        await c.query<IncidentRow>(
          'SELECT id, ref, severity, status, aware_at, created_at, personal_data, high_risk, breach_nature FROM incident ORDER BY created_at DESC',
        )
      ).rows,
    );
  }

  /**
   * ACQUITTEMENT d'un incident (prise en charge). Idempotent : le premier
   * acquittement fait foi (COALESCE), les suivants n'écrasent pas l'horodatage
   * SLA. Audité dans la MÊME transaction. RLS -> hors tenant = introuvable.
   * Renvoie false si l'incident est introuvable (le contrôleur traduit en 404).
   */
  acknowledge(tenant: string, id: string, actor: string): Promise<boolean> {
    return this.db.withTenant(tenant, async (c) => {
      const r = await c.query<{ ref: string }>(
        `UPDATE incident
            SET acknowledged_at = COALESCE(acknowledged_at, now()),
                acknowledged_by = COALESCE(acknowledged_by, $2)
          WHERE id = $1
        RETURNING ref`,
        [id, actor],
      );
      if (r.rowCount === 0) return false;
      await c.query(
        `INSERT INTO audit_log (tenant_id, actor, action, target, detail)
         VALUES ($1, $2, 'incident_ack', 'incident', $3::jsonb)`,
        [tenant, actor, JSON.stringify({ id, ref: r.rows[0].ref })],
      );
      return true;
    });
  }

  /**
   * ASSIGNATION d'un incident à un analyste (case management). Écrase l'assigné
   * précédent (réassignation volontaire). Audité dans la même transaction.
   * RLS -> hors tenant = introuvable. Renvoie false si l'incident est absent.
   */
  assign(tenant: string, id: string, assignee: string, actor: string): Promise<boolean> {
    return this.db.withTenant(tenant, async (c) => {
      const r = await c.query<{ ref: string }>(
        `UPDATE incident SET assigned_to = $2 WHERE id = $1 RETURNING ref`,
        [id, assignee],
      );
      if (r.rowCount === 0) return false;
      await c.query(
        `INSERT INTO audit_log (tenant_id, actor, action, target, detail)
         VALUES ($1, $2, 'incident_assign', 'incident', $3::jsonb)`,
        [tenant, actor, JSON.stringify({ id, ref: r.rows[0].ref, assignee })],
      );
      return true;
    });
  }

  /**
   * RÉSOLUTION d'un incident (clôture opérationnelle). Idempotent : le premier
   * horodatage de résolution fait foi (COALESCE), passe le statut à 'closed'.
   * Audité dans la même transaction. RLS -> hors tenant = introuvable.
   */
  resolve(tenant: string, id: string, actor: string): Promise<boolean> {
    return this.db.withTenant(tenant, async (c) => {
      const r = await c.query<{ ref: string }>(
        `UPDATE incident
            SET resolved_at = COALESCE(resolved_at, now()),
                resolved_by = COALESCE(resolved_by, $2),
                status = 'closed'
          WHERE id = $1
        RETURNING ref`,
        [id, actor],
      );
      if (r.rowCount === 0) return false;
      await c.query(
        `INSERT INTO audit_log (tenant_id, actor, action, target, detail)
         VALUES ($1, $2, 'incident_resolve', 'incident', $3::jsonb)`,
        [tenant, actor, JSON.stringify({ id, ref: r.rows[0].ref })],
      );
      return true;
    });
  }

  /** Métriques de cycle de vie (MTTA/MTTR) des incidents du tenant (RLS). */
  lifecycleMetrics(tenant: string): Promise<LifecycleSummary> {
    const nowMs = Date.now();
    return this.db.withTenantRead(tenant, async (c) => {
      const rows = (
        await c.query<LifecycleDbRow>(
          'SELECT aware_at, acknowledged_at, resolution_due, resolved_at, status, assigned_to FROM incident',
        )
      ).rows;
      return summarizeLifecycle(
        rows.map((r) => ({
          aware_at: r.aware_at === null ? null : r.aware_at.toISOString(),
          acknowledged_at: r.acknowledged_at === null ? null : r.acknowledged_at.toISOString(),
          resolution_due: r.resolution_due === null ? null : r.resolution_due.toISOString(),
          resolved_at: r.resolved_at === null ? null : r.resolved_at.toISOString(),
          status: r.status,
          assigned_to: r.assigned_to,
        })),
        nowMs,
      );
    });
  }

  /** Résumé SLA d'acquittement des incidents du tenant (lecture seule, RLS). */
  slaSummary(tenant: string): Promise<IncidentSlaSummary> {
    const nowMs = Date.now();
    return this.db.withTenantRead(tenant, async (c) => {
      const rows = (
        await c.query<IncidentSlaDbRow>('SELECT ack_due, acknowledged_at, status, severity FROM incident')
      ).rows;
      return summarizeIncidentSla(
        rows.map((r) => ({
          ack_due: r.ack_due === null ? null : r.ack_due.toISOString(),
          acknowledged_at: r.acknowledged_at === null ? null : r.acknowledged_at.toISOString(),
          status: r.status,
          severity: r.severity,
        })),
        nowMs,
      );
    });
  }

  async notification(tenant: string, id: string): Promise<NotificationDossier | null> {
    // 1) Lecture tenant-scopée (RLS). On ne tient pas la connexion DB pendant
    //    l'appel HTTP : on prépare les faits puis on sort de la transaction.
    const prepared = await this.db.withTenantRead(tenant, async (c) => {
      const inc = await c.query<IncidentRow>(SELECT_INCIDENT, [id]);
      if (inc.rows.length === 0) return null;
      const prof = await c.query<ProfileRow>(SELECT_PROFILE);
      return { incident: inc.rows[0], profile: prof.rows[0] ?? null };
    });
    if (!prepared) return null;

    const { incident, profile } = prepared;
    // 2) Délégation au service regtimer (source unique citée).
    const assessment = await this.assess(incident, profile);
    const nature = incident.breach_nature;
    return {
      incident_ref: incident.ref,
      aware_at: assessment.aware_at,
      assessed_at: assessment.assessed_at,
      severity: assessment.severity,
      applicable_count: assessment.applicable_count,
      regimes: assessment.regimes,
      profile_declared: profile !== null,
      breach_nature: nature,
      breach_guidance: nature === null ? null : BREACH_GUIDANCE[nature],
      disclaimer: assessment.disclaimer,
    };
  }

  /**
   * Échéances réglementaires EN COURS, agrégées sur les incidents non clôturés
   * du tenant : étapes actives (en retard / bientôt dues / à venir), triées par
   * urgence. Délègue à regtimer (source unique). Si regtimer est indisponible,
   * l'erreur remonte (503) — pas d'échéances masquées (CLAUDE.md §4).
   */
  async openDeadlines(tenant: string): Promise<OpenDeadlines> {
    const prepared = await this.db.withTenantRead(tenant, async (c) => {
      const inc = await c.query<IncidentRow>(SELECT_OPEN_INCIDENTS, [MAX_OPEN_ASSESSED]);
      const prof = await c.query<ProfileRow>(SELECT_PROFILE);
      return { incidents: inc.rows, profile: prof.rows[0] ?? null };
    });

    const assessments = await Promise.all(prepared.incidents.map((inc) => this.assess(inc, prepared.profile)));
    const pending = prepared.incidents
      .flatMap((inc, i) =>
        assessments[i].regimes.flatMap((r) =>
          r.steps
            .filter((s) => ACTIVE_STATES.has(s.status.state) && s.deadline !== null)
            .map((s) => ({
              incident_ref: inc.ref,
              regime_id: r.id,
              regime_label: r.label,
              regime_ref: r.ref,
              step: s.step,
              description: s.description,
              deadline: s.deadline,
              state: s.status.state,
              remaining_h: s.status.remaining_h,
            })),
        ),
      )
      .sort((a, b) => {
        const rank = STATE_ORDER.indexOf(a.state) - STATE_ORDER.indexOf(b.state);
        if (rank !== 0) return rank;
        return (a.remaining_h ?? Number.MAX_SAFE_INTEGER) - (b.remaining_h ?? Number.MAX_SAFE_INTEGER);
      });

    return {
      generated_at: new Date().toISOString(),
      open_incidents: prepared.incidents.length,
      pending,
      summary: summarizeDeadlines(pending),
    };
  }

  // Faits + délégation regtimer pour un incident donné (partagé par les deux vues).
  private async assess(incident: IncidentRow, profile: ProfileRow | null): Promise<RegAssessment> {
    const severe = SEVERE_BANDS.has(incident.severity);
    const awareIso = (incident.aware_at ?? incident.created_at).toISOString();
    const facts: IncidentFacts = {
      id: incident.ref,
      aware_at: awareIso,
      severity: incident.severity,
      flags: {
        manufacturer: profile?.is_manufacturer ?? false,
        essential_or_important_entity: profile?.is_essential_entity ?? false,
        financial_entity: profile?.is_financial_entity ?? false,
        severe_incident: severe,
        significant_incident: severe,
        major_ict_incident: severe,
        personal_data_breach: incident.personal_data,
        risk_to_rights: incident.personal_data,
        high_risk: incident.high_risk,
      },
    };
    const { assessment } = await this.regtimer.assess(facts);
    return assessment;
  }
}
