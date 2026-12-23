import type { ReactElement } from 'react';
import type { DeadlineState, OpenDeadlines, PendingDeadline } from '@/lib/types';
import { formatDate } from '@/lib/format';

const STATE_LABEL: Record<DeadlineState, string> = {
  overdue: 'En retard',
  due_soon: 'Bientôt dû',
  upcoming: 'À venir',
  conditional: 'Conditionnel', // non remonté par l'API (filtré), présent pour l'exhaustivité du type
};

function remaining(p: PendingDeadline): string {
  if (p.remaining_h === undefined) return '';
  const h = Math.round(p.remaining_h);
  return p.state === 'overdue' ? `en retard de ${Math.abs(h)} h` : `dans ${h} h`;
}

/** Échéances réglementaires en cours sur les incidents ouverts, par urgence. */
export function DeadlinesPanel({ data }: { data: OpenDeadlines }): ReactElement {
  if (data.pending.length === 0) {
    return (
      <p role="status">
        Aucune échéance réglementaire en cours ({data.open_incidents} incident(s) ouvert(s)).
      </p>
    );
  }
  return (
    <table className="data-table">
      <caption>Échéances en cours ({data.open_incidents} incident(s) ouvert(s))</caption>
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
        {data.pending.map((p) => (
          <tr key={`${p.incident_ref}:${p.regime_id}:${p.step}`} className={`deadline deadline-${p.state}`}>
            <td>{STATE_LABEL[p.state]}</td>
            <td>{p.incident_ref}</td>
            <td>{p.regime_label}</td>
            <td>{p.step}</td>
            <td>{formatDate(p.deadline)}</td>
            <td>{remaining(p)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
