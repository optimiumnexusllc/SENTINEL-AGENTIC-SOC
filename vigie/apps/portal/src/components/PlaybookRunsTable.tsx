import type { ReactElement } from 'react';
import { formatDate } from '@/lib/format';
import type { PlaybookRun } from '@/lib/types';

/** Table des exécutions de playbook (runs) du tenant. */
export function PlaybookRunsTable({ items }: { items: readonly PlaybookRun[] }): ReactElement {
  if (items.length === 0) {
    return <p role="status">Aucune exécution de playbook.</p>;
  }
  return (
    <table className="data-table">
      <caption>Exécutions de playbook</caption>
      <thead>
        <tr>
          <th scope="col">Playbook</th>
          <th scope="col">Constat</th>
          <th scope="col">Créé le</th>
          <th scope="col">Détail</th>
        </tr>
      </thead>
      <tbody>
        {items.map((r) => (
          <tr key={r.id}>
            <td>{r.title}</td>
            <td>
              {r.finding_kind} · {r.finding_ref}
            </td>
            <td>{formatDate(r.created_at)}</td>
            <td>
              <a href={`/playbooks/${r.id}`}>Voir les actions</a>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
