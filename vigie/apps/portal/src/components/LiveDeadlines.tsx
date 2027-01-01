'use client';

import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import type { OpenDeadlines, DeadlineSummary } from '@/lib/types';
import { remainingLabel, stateOf, type CountdownState } from '@/lib/countdown';
import { formatDate } from '@/lib/format';

const TICK_MS = 1_000; // compte à rebours vivant, à la seconde
const NONE = 0;

// Bandeau de synthèse transverse (serveur, déterministe) : prochaine échéance + arriéré.
// Le tableau garde le compte à rebours vivant ; ce bandeau répond « quoi d'abord ? ».
function summaryLine(summary: DeadlineSummary): string {
  const next = summary.next;
  const head =
    next === null
      ? 'Aucune échéance à venir'
      : `Prochaine : ${next.regime_label} / ${next.step}` +
        (next.remaining_h === null ? '' : ` dans ${next.remaining_h} h`);
  return `${head} · ${summary.overdue} dépassée(s), ${summary.due_soon} imminente(s)`;
}

function bannerState(summary: DeadlineSummary): CountdownState {
  if (summary.overdue > NONE) return 'overdue';
  if (summary.due_soon > NONE) return 'due_soon';
  return 'upcoming';
}

const STATE_LABEL: Record<CountdownState, string> = {
  overdue: 'En retard',
  due_soon: 'Bientôt dû',
  upcoming: 'À venir',
};

const STATE_ORDER: readonly CountdownState[] = ['overdue', 'due_soon', 'upcoming'];

/**
 * Tableau des échéances recalculé en direct : l'état et le reste sont dérivés du
 * timestamp d'échéance (autoritatif) à l'instant courant, rafraîchis chaque
 * seconde — l'opérateur voit le compte à rebours sans recharger la page.
 */
export function LiveDeadlines({ data }: { data: OpenDeadlines }): ReactElement {
  const [now, setNow] = useState<number>(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, []);

  const dated = data.pending.filter((p) => p.deadline !== null);
  const rows = dated
    .map((p) => ({ p, state: stateOf(p.deadline as string, now) }))
    .sort((a, b) => STATE_ORDER.indexOf(a.state) - STATE_ORDER.indexOf(b.state));

  const banner = (
    <p role="status" className={`deadline-summary deadline-${bannerState(data.summary)}`}>
      {summaryLine(data.summary)}
    </p>
  );

  if (rows.length === 0) {
    return (
      <>
        {banner}
        <p role="status">Aucune échéance réglementaire en cours ({data.open_incidents} incident(s) ouvert(s)).</p>
      </>
    );
  }

  return (
    <>
    {banner}
    <table className="data-table">
      <caption>Échéances en cours ({data.open_incidents} incident(s) ouvert(s)) — compte à rebours vivant</caption>
      <thead>
        <tr>
          <th scope="col">État</th>
          <th scope="col">Incident</th>
          <th scope="col">Régime</th>
          <th scope="col">Étape</th>
          <th scope="col">Échéance</th>
          <th scope="col">Reste</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ p, state }) => (
          <tr key={`${p.incident_ref}:${p.regime_id}:${p.step}`} className={`deadline deadline-${state}`}>
            <td>{STATE_LABEL[state]}</td>
            <td>{p.incident_ref}</td>
            <td>{p.regime_label}</td>
            <td>{p.step}</td>
            <td>{formatDate(p.deadline)}</td>
            <td>{remainingLabel(p.deadline as string, now)}</td>
          </tr>
        ))}
      </tbody>
    </table>
    </>
  );
}
