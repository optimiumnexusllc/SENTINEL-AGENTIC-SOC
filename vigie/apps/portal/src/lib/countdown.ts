// Compte à rebours d'échéances, en fonctions PURES (testables, sans horloge
// implicite : `nowMs` est toujours passé). Partagé par le tableau vivant et la
// pastille de navigation.

const MS_PER_HOUR = 3_600_000;
const HOURS_PER_DAY = 24;
const DUE_SOON_HOURS = 24; // « bientôt dû » si l'échéance est dans moins de 24 h
const DAY_LABEL_THRESHOLD_H = 48; // au-delà de 48 h, on affiche en jours

export type CountdownState = 'overdue' | 'due_soon' | 'upcoming';

/** Heures (signées) jusqu'à l'échéance : négatif = dépassée. */
export function hoursUntil(deadlineIso: string, nowMs: number): number {
  return (Date.parse(deadlineIso) - nowMs) / MS_PER_HOUR;
}

/** État dérivé de l'échéance et de l'instant courant (seuils stables). */
export function stateOf(deadlineIso: string, nowMs: number): CountdownState {
  const h = hoursUntil(deadlineIso, nowMs);
  if (h < 0) return 'overdue';
  if (h < DUE_SOON_HOURS) return 'due_soon';
  return 'upcoming';
}

function magnitude(absHours: number): string {
  if (absHours >= DAY_LABEL_THRESHOLD_H) return `${Math.round(absHours / HOURS_PER_DAY)} j`;
  return `${Math.round(absHours)} h`;
}

/** Libellé lisible : « en retard de X h » / « dans X h » / « dans N j ». */
export function remainingLabel(deadlineIso: string, nowMs: number): string {
  const h = hoursUntil(deadlineIso, nowMs);
  const mag = magnitude(Math.abs(h));
  return h < 0 ? `en retard de ${mag}` : `dans ${mag}`;
}

export interface DeadlineSummary {
  overdue: number;
  due_soon: number;
  total: number;
  soonest: string | null; // échéance la plus proche (ISO), ou null
}

/** Résumé pour la pastille : comptes par urgence + échéance la plus proche. */
export function summarize(pending: readonly { deadline: string | null }[], nowMs: number): DeadlineSummary {
  const dated = pending.flatMap((p) => (p.deadline ? [p.deadline] : []));
  const states = dated.map((d) => stateOf(d, nowMs));
  return {
    overdue: states.filter((s) => s === 'overdue').length,
    due_soon: states.filter((s) => s === 'due_soon').length,
    total: dated.length,
    // Tri lexicographique d'un ISO 8601 UTC = tri chronologique.
    soonest: [...dated].sort()[0] ?? null,
  };
}
