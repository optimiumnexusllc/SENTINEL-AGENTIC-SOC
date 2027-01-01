/**
 * Synthèse TRANSVERSE des échéances réglementaires en cours (pur, aucune E/S). Analogue
 * plateforme de sentinel_reg_timer.summary() : à partir des étapes actives agrégées sur les
 * incidents non clôturés (déjà triées par urgence par le service), donne la PROCHAINE
 * échéance actionnable (la plus proche non dépassée) et le décompte par état. Répond d'un
 * coup d'œil : « que dois-je notifier, et dans combien de temps ? ». Déterministe.
 */
import type { PendingDeadline } from './incidents.service';

const ZERO = 0;

export interface NextDeadline {
  readonly regime_label: string;
  readonly step: string;
  readonly remaining_h: number | null;
  readonly deadline: string | null;
  readonly incident_ref: string;
}

export interface DeadlineSummary {
  readonly overdue: number;
  readonly due_soon: number;
  readonly upcoming: number;
  readonly next: NextDeadline | null;
}

function countState(pending: readonly PendingDeadline[], state: string): number {
  return pending.filter((p) => p.state === state).length;
}

export function summarizeDeadlines(pending: readonly PendingDeadline[]): DeadlineSummary {
  // « Prochaine » = la plus proche NON dépassée (due_soon puis upcoming), par temps restant.
  const timed = pending
    .filter((p) => (p.state === 'due_soon' || p.state === 'upcoming') && p.deadline !== null)
    .slice()
    .sort((a, b) => (a.remaining_h ?? Number.MAX_SAFE_INTEGER) - (b.remaining_h ?? Number.MAX_SAFE_INTEGER));
  const head = timed[ZERO];
  const next: NextDeadline | null =
    head === undefined
      ? null
      : {
          regime_label: head.regime_label,
          step: head.step,
          remaining_h: head.remaining_h ?? null,
          deadline: head.deadline,
          incident_ref: head.incident_ref,
        };
  return {
    overdue: countState(pending, 'overdue'),
    due_soon: countState(pending, 'due_soon'),
    upcoming: countState(pending, 'upcoming'),
    next,
  };
}
