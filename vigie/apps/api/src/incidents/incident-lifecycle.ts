/**
 * CYCLE DE VIE DES INCIDENTS (case management). Là où le SLA d'acquittement
 * (incident-sla.ts) mesure la PRISE EN CHARGE, ce module, pur (aucune E/S),
 * couvre la suite : délai de RÉSOLUTION selon la gravité, statut d'un incident
 * vis-à-vis de son échéance de résolution, et agrégats de temps moyens — MTTA
 * (acquittement) et MTTR (résolution) — cœur de la promesse d'un SOC managé.
 */
const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const MS_PER_MINUTE = MS_PER_SECOND * SECONDS_PER_MINUTE;
const ROUND_TENTHS = 10;

// Délai de résolution cible par gravité (minutes). Plus large que l'acquittement.
const RES_MIN_S1 = 240; // 4 h
const RES_MIN_S2 = 480; // 8 h
const RES_MIN_S3 = 1440; // 24 h
const RES_MIN_S4 = 4320; // 72 h
const RES_SLA_MINUTES: Record<string, number> = { S1: RES_MIN_S1, S2: RES_MIN_S2, S3: RES_MIN_S3, S4: RES_MIN_S4 };
const RES_FALLBACK_MINUTES = RES_MIN_S4;
// Fenêtre « échéance proche » de résolution (1 h).
export const RESOLUTION_DUE_SOON_SECONDS = 3600;
const CLOSED_STATE = 'closed';

export type ResolutionStatus = 'resolved' | 'overdue' | 'due_soon' | 'on_track' | 'closed';

export interface LifecycleRow {
  readonly aware_at: string | null;
  readonly acknowledged_at: string | null;
  readonly resolution_due: string | null;
  readonly resolved_at: string | null;
  readonly status: string;
  readonly assigned_to: string | null;
}

export interface LifecycleSummary {
  readonly at: string;
  readonly mtta_minutes: number | null;
  readonly mttr_minutes: number | null;
  readonly resolved: number;
  readonly resolution_overdue: number;
  readonly unassigned_open: number;
  readonly assigned_open: number;
}

/** Délai de résolution cible (minutes) pour une gravité. */
export function resolutionMinutesFor(severity: string): number {
  return RES_SLA_MINUTES[severity] ?? RES_FALLBACK_MINUTES;
}

/**
 * Statut de résolution. `resolved` dès qu'un horodatage de résolution existe ;
 * `closed` si l'incident est clos sans résolution explicite ; sinon selon
 * l'échéance : `overdue` (passée), `due_soon` (proche), `on_track`.
 */
export function resolutionStatus(
  resolutionDue: string | null,
  resolvedAt: string | null,
  status: string,
  nowMs: number,
): ResolutionStatus {
  if (resolvedAt !== null) return 'resolved';
  if (status === CLOSED_STATE) return 'closed';
  if (resolutionDue === null) return 'on_track';
  const due = Date.parse(resolutionDue);
  if (Number.isNaN(due)) return 'on_track';
  if (due < nowMs) return 'overdue';
  if (due - nowMs <= RESOLUTION_DUE_SOON_SECONDS * MS_PER_SECOND) return 'due_soon';
  return 'on_track';
}

/** Écart en minutes entre deux horodatages ISO, ou null si l'un manque/est invalide. */
function minutesBetween(fromIso: string | null, toIso: string | null): number | null {
  if (fromIso === null || toIso === null) return null;
  const from = Date.parse(fromIso);
  const to = Date.parse(toIso);
  if (Number.isNaN(from) || Number.isNaN(to) || to < from) return null;
  return (to - from) / MS_PER_MINUTE;
}

/** Moyenne arrondie au dixième, ou null si l'échantillon est vide (pas de 0 trompeur). */
function meanMinutes(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return Math.round((sum / values.length) * ROUND_TENTHS) / ROUND_TENTHS;
}

/**
 * Agrège le cycle de vie du parc d'un tenant : MTTA (aware → acquittement), MTTR
 * (aware → résolution), nombre de résolutions, résolutions en dépassement, et
 * incidents ouverts non assignés / assignés. Déterministe.
 */
export function summarizeLifecycle(rows: readonly LifecycleRow[], nowMs: number): LifecycleSummary {
  const mttaSamples = rows
    .map((r) => minutesBetween(r.aware_at, r.acknowledged_at))
    .filter((v): v is number => v !== null);
  const mttrSamples = rows
    .map((r) => minutesBetween(r.aware_at, r.resolved_at))
    .filter((v): v is number => v !== null);
  const statuses = rows.map((r) => resolutionStatus(r.resolution_due, r.resolved_at, r.status, nowMs));
  const openRows = rows.filter((r) => r.resolved_at === null && r.status !== CLOSED_STATE);
  const unassigned = openRows.filter((r) => r.assigned_to === null).length;
  return {
    at: new Date(nowMs).toISOString(),
    mtta_minutes: meanMinutes(mttaSamples),
    mttr_minutes: meanMinutes(mttrSamples),
    resolved: rows.filter((r) => r.resolved_at !== null).length,
    resolution_overdue: statuses.filter((s) => s === 'overdue').length,
    unassigned_open: unassigned,
    assigned_open: openRows.length - unassigned,
  };
}

const ASSIGNEE_MAX_LENGTH = 128;

/** Valide un identifiant d'analyste (non vide, borné). Lève une erreur sinon. */
export function parseAssignee(raw: unknown): string {
  if (typeof raw !== 'string') throw new Error('assignee doit être une chaîne');
  const v = raw.trim();
  if (v.length === 0) throw new Error('assignee ne peut pas être vide');
  if (v.length > ASSIGNEE_MAX_LENGTH) throw new Error('assignee trop long');
  return v;
}
