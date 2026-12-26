/**
 * SLA DE PRISE EN CHARGE DES INCIDENTS (§10). Un SOC managé promet un délai
 * d'acquittement selon la gravité. Ce module, pur (aucune E/S), définit ce délai,
 * classe un incident par rapport à son échéance d'acquittement et agrège un
 * résumé par gravité. Mesurer ces dépassements est le cœur de la promesse SOC.
 */
const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;

// Délai d'acquittement cible par gravité (minutes). S1 le plus serré.
const ACK_MIN_S1 = 15;
const ACK_MIN_S2 = 60;
const ACK_MIN_S3 = 240;
const ACK_MIN_S4 = 1440;
const ACK_SLA_MINUTES: Record<string, number> = { S1: ACK_MIN_S1, S2: ACK_MIN_S2, S3: ACK_MIN_S3, S4: ACK_MIN_S4 };
const ACK_FALLBACK_MINUTES = ACK_MIN_S4; // gravité inconnue -> le délai le plus large
// Fenêtre « échéance proche » (15 min) : les SLA d'acquittement sont courts.
export const ACK_DUE_SOON_SECONDS = 900;
export const INCIDENT_SEVERITIES: readonly string[] = ['S1', 'S2', 'S3', 'S4'];
// États où l'incident attend encore une prise en charge.
const OPEN_STATES: readonly string[] = ['open', 'triage'];

export type AckStatus = 'acknowledged' | 'overdue' | 'due_soon' | 'on_track' | 'closed';

export interface IncidentSlaRow {
  readonly ack_due: string | null;
  readonly acknowledged_at: string | null;
  readonly status: string;
  readonly severity: string | null;
}

export interface SeverityCount {
  readonly open: number;
  readonly overdue: number;
}

export interface IncidentSlaSummary {
  readonly at: string;
  readonly open: number;
  readonly overdue: number;
  readonly due_soon: number;
  readonly acknowledged: number;
  readonly by_severity: Record<string, SeverityCount>;
}

/** Délai d'acquittement cible (minutes) pour une gravité. */
export function ackMinutesFor(severity: string): number {
  return ACK_SLA_MINUTES[severity] ?? ACK_FALLBACK_MINUTES;
}

/**
 * Statut d'acquittement. `acknowledged` dès qu'il a été pris en charge ; `closed`
 * si l'incident n'attend plus de prise en charge (contenu/éradiqué/clos) ; sinon
 * selon l'échéance : `overdue` (passée), `due_soon` (proche), `on_track`.
 */
export function ackStatus(
  ackDue: string | null,
  acknowledgedAt: string | null,
  status: string,
  nowMs: number,
): AckStatus {
  if (acknowledgedAt !== null) return 'acknowledged';
  if (!OPEN_STATES.includes(status)) return 'closed';
  if (ackDue === null) return 'on_track';
  const due = Date.parse(ackDue);
  if (Number.isNaN(due)) return 'on_track';
  if (due < nowMs) return 'overdue';
  if (due - nowMs <= ACK_DUE_SOON_SECONDS * MS_PER_SECOND) return 'due_soon';
  return 'on_track';
}

function emptySeverities(): Record<string, SeverityCount> {
  return INCIDENT_SEVERITIES.reduce<Record<string, SeverityCount>>(
    (acc, s) => ({ ...acc, [s]: { open: 0, overdue: 0 } }),
    {},
  );
}

/**
 * Résumé SLA d'acquittement : incidents en attente de prise en charge, en
 * dépassement, proches de l'échéance, et déjà acquittés. `open` compte ceux qui
 * attendent encore (ni acquittés, ni clos). Dépassements ventilés par gravité.
 */
export function summarizeIncidentSla(rows: readonly IncidentSlaRow[], nowMs: number): IncidentSlaSummary {
  const statuses = rows.map((r) => ({
    severity: r.severity,
    status: ackStatus(r.ack_due, r.acknowledged_at, r.status, nowMs),
  }));
  const awaiting = statuses.filter((s) => s.status !== 'closed' && s.status !== 'acknowledged');
  const by_severity = awaiting.reduce<Record<string, SeverityCount>>((acc, s) => {
    if (s.severity === null || !INCIDENT_SEVERITIES.includes(s.severity)) return acc;
    const prev = acc[s.severity];
    const overdue = prev.overdue + (s.status === 'overdue' ? 1 : 0);
    return { ...acc, [s.severity]: { open: prev.open + 1, overdue } };
  }, emptySeverities());

  const count = (want: AckStatus): number => statuses.filter((s) => s.status === want).length;
  return {
    at: new Date(nowMs).toISOString(),
    open: awaiting.length,
    overdue: count('overdue'),
    due_soon: count('due_soon'),
    acknowledged: count('acknowledged'),
    by_severity,
  };
}

/** Durée (secondes) d'un délai d'acquittement — utilitaire d'affichage/test. */
export function ackSecondsFor(severity: string): number {
  return ackMinutesFor(severity) * SECONDS_PER_MINUTE;
}
