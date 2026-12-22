import type { ReactElement } from 'react';
import type { Vulnerability } from '@/lib/types';
import { formatDate } from '@/lib/format';
import { PriorityBadge } from './PriorityBadge';

const EMPTY = '—';

/**
 * Tableau des vulnérabilités priorisées. Table sémantique (caption, en-têtes
 * `scope="col"`). Le badge KEV signale une exploitation active connue (sens
 * porté par le texte, pas la couleur seule).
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
          <th scope="col">CVSS</th>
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
          </tr>
        ))}
      </tbody>
    </table>
  );
}
