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

export interface DecisionProvenance {
  verb: string; // « Approuvé » / « Rejeté »
  by: string; // identité du décideur (4-eyes)
  at: string; // horodatage ISO de la décision
}

/**
 * Attribution d'une décision (traçabilité 4-eyes), ou null si l'action n'est pas
 * encore décidée. Rendu décidé par la décision EFFECTIVE (état + horodatage),
 * pas par l'intention : un rejeu idempotent ne change ni le décideur ni l'heure.
 */
export function decisionProvenance(
  action: Pick<PlaybookAction, 'state' | 'decided_by' | 'decided_at'>,
): DecisionProvenance | null {
  if (action.state === 'proposed' || !action.decided_by || !action.decided_at) return null;
  return { verb: stateLabel(action.state), by: action.decided_by, at: action.decided_at };
}
