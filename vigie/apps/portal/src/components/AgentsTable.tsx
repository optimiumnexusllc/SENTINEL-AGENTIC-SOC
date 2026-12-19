import type { ReactElement } from 'react';
import { formatDate } from '@/lib/format';
import type { Agent } from '@/lib/types';

const EMPTY = '—';

/** Table des agents enrôlés du tenant. */
export function AgentsTable({ items }: { items: readonly Agent[] }): ReactElement {
  if (items.length === 0) {
    return <p role="status">Aucun agent enrôlé.</p>;
  }
  return (
    <table className="data-table">
      <caption>Agents enrôlés</caption>
      <thead>
        <tr>
          <th scope="col">Identifiant</th>
          <th scope="col">Actif lié</th>
          <th scope="col">Enrôlé le</th>
        </tr>
      </thead>
      <tbody>
        {items.map((a) => (
          <tr key={a.agent_id}>
            <td>{a.agent_id}</td>
            <td>{a.asset_id ?? EMPTY}</td>
            <td>{formatDate(a.enrolled_at)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
