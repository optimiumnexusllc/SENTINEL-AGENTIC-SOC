import type { ActionDecision, ActionState, PlaybookAction } from './types';

// Libellés et « tone » des décisions/états d'action SOAR. Sens porté par le
// texte (WCAG 1.4.1) ; le tone est mappé en couleurs accessibles par la CSS.

const DECISION_LABEL: Record<ActionDecision, string> = {
  auto: 'Automatique',
  needs_approval: 'À approuver',
  blocked: 'Bloqué',
};

const DECISION_TONE: Record<ActionDecision, string> = {
  auto: 'neutral',
  needs_approval: 'warning',
  blocked: 'danger',
};

const STATE_LABEL: Record<ActionState, string> = {
  proposed: 'Proposé',
  approved: 'Approuvé',
  rejected: 'Rejeté',
};

export function decisionLabel(decision: ActionDecision): string {
  return DECISION_LABEL[decision];
}

export function decisionTone(decision: ActionDecision): string {
  return DECISION_TONE[decision];
}

export function stateLabel(state: ActionState): string {
  return STATE_LABEL[state];
}

/** Une action n'est décidable (approuver/rejeter) que si elle attend une approbation. */
export function canDecide(action: Pick<PlaybookAction, 'decision' | 'state'>): boolean {
  return action.decision === 'needs_approval' && action.state === 'proposed';
}
