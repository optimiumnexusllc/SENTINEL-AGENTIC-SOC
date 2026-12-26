/**
 * WORKLIST « À TRAITER » DU TENANT. La posture (tenant-posture.ts) annonce un
 * verdict et des compteurs ; cette couche, pure (aucune E/S), transforme le
 * verdict en action en listant les éléments RÉELLEMENT en dépassement pour le
 * tenant : vulnérabilités hors délai de remédiation et incidents hors délai
 * d'acquittement. Les règles de dépassement ne sont pas redéfinies ici : on
 * réutilise `slaStatus` / `ackStatus` (source unique, CLAUDE.md §1/§5), on ne
 * garde que le statut `overdue`, et on trie du plus en retard au moins en retard.
 */
import { slaStatus } from '../vulnerabilities/sla';
import { ackStatus } from '../incidents/incident-sla';

const MS_PER_SECOND = 1000;
const OVERDUE = 'overdue';

export interface VulnWorkRow {
  readonly id: string;
  readonly cve: string | null;
  readonly band: string | null;
  readonly sla_due: string | null;
  readonly state: string;
  readonly accepted_until?: string | null;
}

export interface IncidentWorkRow {
  readonly id: string;
  readonly ref: string;
  readonly severity: string | null;
  readonly ack_due: string | null;
  readonly acknowledged_at: string | null;
  readonly status: string;
}

export interface WorklistVuln {
  readonly id: string;
  readonly cve: string | null;
  readonly band: string | null;
  readonly sla_due: string | null;
  readonly overdue_seconds: number;
}

export interface WorklistIncident {
  readonly id: string;
  readonly ref: string;
  readonly severity: string | null;
  readonly ack_due: string | null;
  readonly overdue_seconds: number;
}

export interface Worklist {
  readonly at: string;
  readonly vulnerabilities: readonly WorklistVuln[];
  readonly incidents: readonly WorklistIncident[];
}

/** Secondes écoulées depuis une échéance passée (0 si l'échéance est absente). */
function overdueSeconds(due: string | null, nowMs: number): number {
  if (due === null) return 0;
  const at = Date.parse(due);
  if (Number.isNaN(at)) return 0;
  return Math.max(0, Math.floor((nowMs - at) / MS_PER_SECOND));
}

/** Tri décroissant par retard : le plus en dépassement en tête. */
function byMostOverdue(a: { overdue_seconds: number }, b: { overdue_seconds: number }): number {
  return b.overdue_seconds - a.overdue_seconds;
}

/**
 * Construit la worklist du tenant : vulnérabilités et incidents en dépassement,
 * chacun avec son retard, triés du plus urgent au moins urgent.
 */
export function buildWorklist(
  vulnRows: readonly VulnWorkRow[],
  incidentRows: readonly IncidentWorkRow[],
  nowMs: number,
): Worklist {
  const vulnerabilities = vulnRows
    .filter((r) => slaStatus(r.sla_due, r.state, nowMs, r.accepted_until ?? null) === OVERDUE)
    .map((r) => ({
      id: r.id,
      cve: r.cve,
      band: r.band,
      sla_due: r.sla_due,
      overdue_seconds: overdueSeconds(r.sla_due, nowMs),
    }))
    .sort(byMostOverdue);

  const incidents = incidentRows
    .filter((r) => ackStatus(r.ack_due, r.acknowledged_at, r.status, nowMs) === OVERDUE)
    .map((r) => ({
      id: r.id,
      ref: r.ref,
      severity: r.severity,
      ack_due: r.ack_due,
      overdue_seconds: overdueSeconds(r.ack_due, nowMs),
    }))
    .sort(byMostOverdue);

  return { at: new Date(nowMs).toISOString(), vulnerabilities, incidents };
}
