import type { ReactElement } from 'react';
import { formatDate } from '@/lib/format';
import type { BreachNature, Incident, PendingDeadline } from '@/lib/types';
import { deadlineBadge } from '@/lib/reg-deadline';
import { ackIncidentAction } from '@/app/incidents/actions';

// États où un incident attend encore une prise en charge (acquittable).
const OPEN_STATES: readonly string[] = ['open', 'triage'];

// Libellé court de la nature de l'atteinte (le sens passe par le texte).
const NATURE_SHORT: Record<'confidentiality' | 'availability' | 'integrity', string> = {
  confidentiality: 'confidentialité',
  availability: 'disponibilité',
  integrity: 'intégrité',
};

function natureShort(nature: BreachNature): string | null {
  return nature === null ? null : NATURE_SHORT[nature];
}

function AckButton({ id }: { id: string }): ReactElement {
  return (
    <form action={ackIncidentAction}>
      <input type="hidden" name="id" value={id} />
      <button type="submit">Acquitter</button>
    </form>
  );
}

// Pastille d'échéance réglementaire : le sens est dans le texte (libellé + lecture
// d'écran), la couleur n'est qu'un renfort (WCAG). `data-tone` pilote le style.
function DeadlinePill({ deadline }: { deadline: PendingDeadline }): ReactElement {
  const badge = deadlineBadge(deadline);
  return (
    <span className="reg-pill" data-tone={badge.tone}>
      <span aria-hidden="true">{badge.label}</span>
      <span className="sr-only">{badge.srText}</span>
    </span>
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
  deadlines,
}: {
  items: readonly Incident[];
  canAck?: boolean;
  deadlines?: ReadonlyMap<string, PendingDeadline>;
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
            <td>
              {i.personal_data ? 'Oui' : 'Non'}
              {natureShort(i.breach_nature) !== null && (
                <>
                  {' '}
                  <span className="nature-tag">{natureShort(i.breach_nature)}</span>
                </>
              )}
            </td>
            <td>
              <a href={`/incidents/${i.id}/notification`}>Dossier réglementaire</a>
              {deadlines?.get(i.ref) !== undefined && (
                <>
                  {' '}
                  <DeadlinePill deadline={deadlines.get(i.ref)!} />
                </>
              )}
            </td>
            {canAck && <td>{OPEN_STATES.includes(i.status) ? <AckButton id={i.id} /> : '—'}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
