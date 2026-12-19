import type { DeadlineState } from './types';

// Étiquettes et « tone » des états d'échéance réglementaire. Le tone est une
// intention sémantique (pas une couleur brute) ; globals.css le mappe sur des
// paires contrastées. Le sens est aussi porté par le libellé (WCAG 1.4.1).

const LABEL_BY_STATE: Record<DeadlineState, string> = {
  overdue: 'En retard',
  due_soon: 'Imminent',
  upcoming: 'À venir',
  conditional: 'Conditionnel',
};

const TONE_BY_STATE: Record<DeadlineState, string> = {
  overdue: 'danger',
  due_soon: 'warning',
  upcoming: 'neutral',
  conditional: 'caution',
};

export function deadlineLabel(state: DeadlineState): string {
  return LABEL_BY_STATE[state];
}

export function deadlineTone(state: DeadlineState): string {
  return TONE_BY_STATE[state];
}
