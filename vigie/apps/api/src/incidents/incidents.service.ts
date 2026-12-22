import { Injectable } from '@nestjs/common';
import { DbService } from '../db/db.service';
import { RegTimerClient } from '../regtimer/regtimer.client';
import type { RegRegime } from '../regtimer/regtimer.types';

export interface IncidentRow {
  id: string;
  ref: string;
  severity: string;
  status: string;
  aware_at: Date | null;
  created_at: Date;
  personal_data: boolean;
  high_risk: boolean;
}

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
  disclaimer: string;
}

// Un incident « grave » au sens CRA/NIS2/DORA : bandes de sévérité hautes (§10).
const SEVERE_BANDS = new Set(['S1', 'S2']);

const SELECT_INCIDENT =
  `SELECT id, ref, severity, status, aware_at, created_at, personal_data, high_risk
   FROM incident WHERE id = $1`;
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
          'SELECT id, ref, severity, status, aware_at, created_at, personal_data, high_risk FROM incident ORDER BY created_at DESC',
        )
      ).rows,
    );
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
    const severe = SEVERE_BANDS.has(incident.severity);
    // aware_at (instant de connaissance) ; à défaut, l'ouverture de l'incident.
    const awareIso = (incident.aware_at ?? incident.created_at).toISOString();

    // 2) Délégation au service regtimer (source unique citée).
    const { assessment } = await this.regtimer.assess({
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
    });

    return {
      incident_ref: incident.ref,
      aware_at: assessment.aware_at,
      assessed_at: assessment.assessed_at,
      severity: assessment.severity,
      applicable_count: assessment.applicable_count,
      regimes: assessment.regimes,
      profile_declared: profile !== null,
      disclaimer: assessment.disclaimer,
    };
  }
}
