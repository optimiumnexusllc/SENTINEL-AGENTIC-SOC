import type { ReactElement } from 'react';
import { formatDate } from '@/lib/format';
import type { Incident } from '@/lib/types';

/** Table des incidents du tenant, avec lien vers le dossier de notification. */
export function IncidentsTable({ items }: { items: readonly Incident[] }): ReactElement {
  if (items.length === 0) {
    return <p role="status">Aucun incident pour ce tenant.</p>;
  }
  return (
    <table className="data-table">
      <caption>Incidents</caption>
      <thead>
        <tr>
          <th scope="col">Référence</th>
          <th scope="col">Sévérité</th>
          <th scope="col">Statut</th>
          <th scope="col">Connaissance</th>
          <th scope="col">Données perso.</th>
          <th scope="col">Notification</th>
        </tr>
      </thead>
      <tbody>
        {items.map((i) => (
          <tr key={i.id}>
            <td>{i.ref}</td>
            <td>{i.severity}</td>
            <td>{i.status}</td>
            <td>{formatDate(i.aware_at)}</td>
            <td>{i.personal_data ? 'Oui' : 'Non'}</td>
            <td>
              <a href={`/incidents/${i.id}/notification`}>Dossier réglementaire</a>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
