'use client';

import { useState, type ReactElement } from 'react';
import type { IssueAllReport } from '@/lib/types';

type State =
  | { kind: 'idle' }
  | { kind: 'running' }
  | { kind: 'done'; report: IssueAllReport }
  | { kind: 'conflict' }
  | { kind: 'error' };

const HTTP_CONFLICT = 409;

/**
 * Déclenche l'émission groupée (ré-émission + archivage des relevés non archivés)
 * sous leadership. Affiche un résumé honnête : exécuté (totaux par issue), ou
 * « déjà en cours » (409, leadership détenu ailleurs), ou erreur.
 */
export function IssueAllButton(): ReactElement {
  const [state, setState] = useState<State>({ kind: 'idle' });

  const run = async (): Promise<void> => {
    setState({ kind: 'running' });
    try {
      const res = await fetch('/api/platform-issue-all', { method: 'POST' });
      if (res.status === HTTP_CONFLICT) {
        setState({ kind: 'conflict' });
        return;
      }
      if (!res.ok) {
        setState({ kind: 'error' });
        return;
      }
      setState({ kind: 'done', report: (await res.json()) as IssueAllReport });
    } catch {
      setState({ kind: 'error' });
    }
  };

  return (
    <div>
      <button type="button" onClick={run} disabled={state.kind === 'running'}>
        {state.kind === 'running' ? 'Émission en cours…' : 'Émettre + archiver les relevés manquants'}
      </button>

      {state.kind === 'done' && (
        <p role="status" className="banner banner-ok">
          Émission groupée exécutée (réplique {state.report.leader ?? '—'}) :{' '}
          <strong>{state.report.totals.issued}</strong> émis,{' '}
          <strong>{state.report.totals.archived}</strong> archivés,{' '}
          <strong>{state.report.totals.failed}</strong> en échec sur{' '}
          <strong>{state.report.totals.candidates}</strong> candidat(s).
        </p>
      )}
      {state.kind === 'conflict' && (
        <p role="status" className="banner banner-warn">
          Émission groupée déjà en cours sur une autre réplique (leadership détenu). Réessayez plus tard.
        </p>
      )}
      {state.kind === 'error' && (
        <p role="alert" className="banner banner-warn">
          Émission groupée indisponible (rôle « platform » requis, ou service indisponible).
        </p>
      )}
    </div>
  );
}
