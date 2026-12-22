import type { ReactElement } from 'react';
import { decisionLabel, decisionTone } from '@/lib/soar';
import type { ActionDecision } from '@/lib/types';

/** Pastille de décision SOAR : sens porté par le texte, pas la couleur seule. */
export function DecisionBadge({ decision }: { decision: ActionDecision }): ReactElement {
  return (
    <span className="badge" data-tone={decisionTone(decision)}>
      {decisionLabel(decision)}
    </span>
  );
}
