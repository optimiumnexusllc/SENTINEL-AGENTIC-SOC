import type { ReactElement } from 'react';
import { formatDate } from '@/lib/format';
import { decisionProvenance } from '@/lib/soar';
import type { PlaybookAction } from '@/lib/types';

/**
 * Attribution d'une décision SOAR (qui, quand) — traçabilité 4-eyes visible.
 * N'affiche rien tant que l'action n'est pas décidée.
 */
export function DecisionProvenance({ action }: { action: PlaybookAction }): ReactElement | null {
  const prov = decisionProvenance(action);
  if (!prov) return null;
  return (
    <p className="muted">
      {prov.verb} par <strong>{prov.by}</strong> le {formatDate(prov.at)}
    </p>
  );
}
