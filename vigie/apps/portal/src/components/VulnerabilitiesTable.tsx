import type { ReactElement } from 'react';
import type { Vulnerability } from '@/lib/types';
import { formatDate } from '@/lib/format';
import { PriorityBadge } from './PriorityBadge';
import { acceptAction } from '@/app/vulnerabilities/actions';

const EMPTY = '—';
const REASON_MIN_LEN = 8;
// États encore soumis au SLA : seuls ceux-là peuvent faire l'objet d'une acceptation.
const ACCEPTABLE_STATES: readonly string[] = ['open', 'in_progress'];

function AcceptRiskForm({ id }: { id: string }): ReactElement {
  return (
    <details>
      <summary>Accepter le risque</summary>
      <form action={acceptAction} className="accept-form">
        <input type="hidden" name="id" value={id} />
        <label>
          Justification
          <textarea name="reason" required minLength={REASON_MIN_LEN} rows={2} />
        </label>
        <label>
          Échéance
          <input type="date" name="until" required />
        </label>
        <button type="submit">Accepter (borné)</button>
      </form>
    </details>
  );
}

/**
 * Tableau des vulnérabilités priorisées. Table sémantique (caption, en-têtes
 * `scope="col"`). Le badge KEV signale une exploitation active connue (sens
 * porté par le texte, pas la couleur seule). Un responder peut accepter le risque
 * d'une vulnérabilité ouverte, toujours avec justification et échéance (l'API
 * borne et fait ré-entrer la vuln dans le SLA à l'expiration).
 */
export function VulnerabilitiesTable({
  items,
  canAccept = false,
}: {
  items: readonly Vulnerability[];
  canAccept?: boolean;
}): ReactElement {
  if (items.length === 0) {
    return <p role="status">Aucune vulnérabilité pour ce tenant.</p>;
  }
  return (
    <table className="data-table">
      <caption>Vulnérabilités priorisées</caption>
      <thead>
        <tr>
          <th scope="col">CVE</th>
          <th scope="col">Composant</th>
          <th scope="col">Priorité</th>
          <th scope="col">CVSS</th>
          <th scope="col">Échéance SLA</th>
          <th scope="col">Statut</th>
          {canAccept && <th scope="col">Risque</th>}
        </tr>
      </thead>
      <tbody>
        {items.map((v) => (
          <tr key={v.id}>
            <td>{v.cve ?? EMPTY}</td>
            <td>{v.component ?? EMPTY}</td>
            <td>
              <PriorityBadge band={v.band} />{' '}
              {v.kev && (
                <span className="badge" data-tone="danger" title="Activement exploité (KEV)">
                  KEV
                </span>
              )}
            </td>
            <td>{v.cvss ?? EMPTY}</td>
            <td>{formatDate(v.sla_due)}</td>
            <td>{v.state}</td>
            {canAccept && <td>{ACCEPTABLE_STATES.includes(v.state) ? <AcceptRiskForm id={v.id} /> : EMPTY}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
