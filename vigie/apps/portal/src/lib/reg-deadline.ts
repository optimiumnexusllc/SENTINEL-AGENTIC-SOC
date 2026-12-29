import type { DeadlineState, PendingDeadline } from './types';

/**
 * Sélection et mise en forme, côté portail, de l'échéance réglementaire la PLUS
 * urgente par incident (ex. RGPD art. 33 — 72 h). Pur : aucune donnée inventée, le
 * sens est porté par le TEXTE (jamais la couleur seule — WCAG).
 */

// Ordre d'urgence, du plus urgent au moins urgent. Le rang est la POSITION dans cette
// liste (pas de littéraux numériques). Le conditionnel n'est pas un compte à rebours
// actif ; il est filtré en amont par l'API, mais reste classé en dernier par sûreté.
const URGENCY_ORDER: readonly DeadlineState[] = ['overdue', 'due_soon', 'upcoming', 'conditional'];
const NOT_FOUND = -1; // valeur de retour d'Array.indexOf en l'absence de correspondance
const NO_REMAINING = Number.POSITIVE_INFINITY;

function urgencyRank(state: DeadlineState): number {
  const rank = URGENCY_ORDER.indexOf(state);
  return rank === NOT_FOUND ? URGENCY_ORDER.length : rank;
}

function remainingOf(d: PendingDeadline): number {
  return typeof d.remaining_h === 'number' ? d.remaining_h : NO_REMAINING;
}

function moreUrgent(a: PendingDeadline, b: PendingDeadline): PendingDeadline {
  const byState = urgencyRank(a.state) - urgencyRank(b.state);
  if (byState !== 0) return byState < 0 ? a : b;
  return remainingOf(a) <= remainingOf(b) ? a : b;
}

/**
 * Pour chaque incident (clé = `incident_ref`), l'échéance en cours la plus urgente.
 * Les échéances sans compte à rebours actif sont supposées déjà filtrées par l'API
 * (`OpenDeadlines.pending`).
 */
export function soonestDeadlineByRef(pending: readonly PendingDeadline[]): Map<string, PendingDeadline> {
  return pending.reduce((acc, d) => {
    const current = acc.get(d.incident_ref);
    acc.set(d.incident_ref, current === undefined ? d : moreUrgent(current, d));
    return acc;
  }, new Map<string, PendingDeadline>());
}

const STATE_LABEL: Record<DeadlineState, string> = {
  overdue: 'Notification en retard',
  due_soon: 'Échéance proche',
  upcoming: 'À notifier',
  conditional: 'Sous conditions',
};

export interface RegulatorySummary {
  overdue: number; // notifications dont l'échéance est dépassée
  dueSoon: number; // notifications dont l'échéance approche
}

const ZERO = 0;
const ONE = 1;

/**
 * Compte, sur l'ensemble des échéances en cours, celles qui sont dépassées et celles
 * qui approchent. Sert à décider s'il faut alerter en tête de liste. Pur, déterministe.
 */
export function regulatorySummary(pending: readonly PendingDeadline[]): RegulatorySummary {
  return pending.reduce(
    (acc, d) => ({
      overdue: acc.overdue + (d.state === 'overdue' ? ONE : ZERO),
      dueSoon: acc.dueSoon + (d.state === 'due_soon' ? ONE : ZERO),
    }),
    { overdue: ZERO, dueSoon: ZERO },
  );
}

export interface DeadlineBadge {
  tone: DeadlineState; // pour le style uniquement ; le sens est dans `label`/`srText`
  label: string; // ex. « art. 33 — Échéance proche »
  srText: string; // phrase complète pour lecteur d'écran
}

/**
 * Libellé accessible d'une échéance : état + référence du régime (ex. « art. 33 ») +
 * heures restantes quand elles sont connues. Tout le sens est dans le texte.
 */
export function deadlineBadge(d: PendingDeadline): DeadlineBadge {
  const state = STATE_LABEL[d.state];
  const label = `${d.regime_ref} — ${state}`;
  const remaining =
    typeof d.remaining_h === 'number'
      ? `, ${d.remaining_h} h restantes`
      : '';
  const srText = `${d.regime_label}, ${d.regime_ref} : ${state}${remaining}`;
  return { tone: d.state, label, srText };
}
