import type { ReactElement } from 'react';
import { formatDate } from '@/lib/format';
import type { Incident } from '@/lib/types';
import { ackIncidentAction } from '@/app/incidents/actions';

// États où un incident attend encore une prise en charge (acquittable).
const OPEN_STATES: readonly string[] = ['open', 'triage'];

function AckButton({ id }: { id: string }): ReactElement {
  return (
    <form action={ackIncidentAction}>
      <input type="hidden" name="id" value={id} />
      <button type="submit">Acquitter</button>
    </form>
  );
}

/**
 * Table des incidents du tenant, avec lien vers le dossier de notification. Un
 * responder peut acquitter (prendre en charge) un incident encore ouvert ;
 * l'horodatage SLA et l'audit sont posés côté API.
 */
export function IncidentsTable({
  items,
  canAck = false,
}: {
  items: readonly Incident[];
  canAck?: boolean;
}): ReactElement {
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
          {canAck && <th scope="col">Prise en charge</th>}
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
            {canAck && <td>{OPEN_STATES.includes(i.status) ? <AckButton id={i.id} /> : '—'}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
