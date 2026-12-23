import { Injectable } from '@nestjs/common';
import { ComplianceService } from '../compliance/compliance.service';
import { IncidentsService } from '../incidents/incidents.service';
import { TenantsService } from '../tenants/tenants.service';

export interface TenantComplianceRow {
  id: string;
  slug: string;
  name: string;
  declared: boolean;
  applicable_regimes: number;
  overdue: number | null; // null si les échéances n'ont pu être calculées
  due_soon: number | null;
  deadlines_available: boolean;
  // Posture d'archivage : état de la DERNIÈRE émission (null si jamais émis).
  last_issued_at: string | null;
  last_signed: boolean | null;
  last_timestamped: boolean | null;
  last_archived: boolean | null;
}

export interface PlatformComplianceOverview {
  generated_at: string;
  tenants: TenantComplianceRow[];
  totals: {
    tenants: number;
    declared: number;
    overdue: number;
    due_soon: number;
    issued: number; // tenants ayant émis ≥ 1 relevé
    archived: number; // tenants dont la dernière émission est archivée (coffre WORM)
  };
}

const MAX_TENANTS = 200; // borne le fan-out de la vue plateforme

/**
 * Vue plateforme (supervision du parc) : agrège, par tenant, le profil déclaré,
 * le nombre de régimes applicables (matrice) et les échéances en retard / bientôt
 * dues. Opération PLATEFORME : itère les tenants par id (même modèle de confiance
 * que le provisioning). La matrice est locale (fiable) ; les échéances dépendent
 * de regtimer et DÉGRADENT par tenant (deadlines_available=false) sans faire
 * échouer toute la vue — l'indisponibilité est signalée, jamais masquée.
 */
@Injectable()
export class PlatformService {
  constructor(
    private readonly tenants: TenantsService,
    private readonly compliance: ComplianceService,
    private readonly incidents: IncidentsService,
  ) {}

  async complianceOverview(): Promise<PlatformComplianceOverview> {
    const all = (await this.tenants.list()).slice(0, MAX_TENANTS);
    const rows = await Promise.all(all.map((t) => this.rowFor(t.id, t.slug, t.name)));
    const totals = {
      tenants: rows.length,
      declared: rows.filter((r) => r.declared).length,
      overdue: rows.reduce((acc, r) => acc + (r.overdue ?? 0), 0),
      due_soon: rows.reduce((acc, r) => acc + (r.due_soon ?? 0), 0),
      issued: rows.filter((r) => r.last_issued_at !== null).length,
      archived: rows.filter((r) => r.last_archived === true).length,
    };
    return { generated_at: new Date().toISOString(), tenants: rows, totals };
  }

  private async rowFor(id: string, slug: string, name: string): Promise<TenantComplianceRow> {
    const matrix = await this.compliance.matrix(id);
    const applicable = matrix.regimes.filter((r) => r.applicable).length;
    const deadlines = await this.deadlineCounts(id);
    const last = await this.compliance.lastIssuance(id);
    return {
      id,
      slug,
      name,
      declared: matrix.declared,
      applicable_regimes: applicable,
      overdue: deadlines.overdue,
      due_soon: deadlines.due_soon,
      deadlines_available: deadlines.available,
      last_issued_at: last ? last.at : null,
      last_signed: last ? last.signed : null,
      last_timestamped: last ? last.timestamped : null,
      last_archived: last ? last.archived : null,
    };
  }

  private async deadlineCounts(tenant: string): Promise<{ overdue: number | null; due_soon: number | null; available: boolean }> {
    try {
      const { pending } = await this.incidents.openDeadlines(tenant);
      return {
        overdue: pending.filter((p) => p.state === 'overdue').length,
        due_soon: pending.filter((p) => p.state === 'due_soon').length,
        available: true,
      };
    } catch {
      return { overdue: null, due_soon: null, available: false }; // regtimer indisponible pour ce tenant
    }
  }
}
