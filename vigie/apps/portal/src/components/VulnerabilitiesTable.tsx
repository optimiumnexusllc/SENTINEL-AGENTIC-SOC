import type { ReactElement } from 'react';
import type { Vulnerability } from '@/lib/types';
import { formatDate } from '@/lib/format';
import { PriorityBadge } from './PriorityBadge';

const EMPTY = '—';

/**
 * Tableau des vulnérabilités priorisées. Table sémantique (caption, en-têtes
 * `scope="col"`) pour les lecteurs d'écran ; état vide annoncé via role=status.
 */
export function VulnerabilitiesTable({ items }: { items: readonly Vulnerability[] }): ReactElement {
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
          <th scope="col">Échéance SLA</th>
          <th scope="col">Statut</th>
        </tr>
      </thead>
      <tbody>
        {items.map((v) => (
          <tr key={v.id}>
            <td>{v.cve ?? EMPTY}</td>
            <td>{v.component ?? EMPTY}</td>
            <td>
              <PriorityBadge band={v.band} />
            </td>
            <td>{formatDate(v.sla_due)}</td>
            <td>{v.status}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
