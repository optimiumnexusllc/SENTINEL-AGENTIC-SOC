import type { ReactElement } from 'react';
import { deadlineLabel, deadlineTone } from '@/lib/notification';
import type { DeadlineState } from '@/lib/types';

/** Pastille d'état d'échéance : sens porté par le texte, pas la couleur seule. */
export function DeadlineBadge({ state }: { state: DeadlineState }): ReactElement {
  return (
    <span className="badge" data-tone={deadlineTone(state)}>
      {deadlineLabel(state)}
    </span>
  );
}
