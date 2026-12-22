import type { ReactElement } from 'react';
import type { TenantSummary } from '@/lib/types';

/** Table des tenants provisionnés (vue plateforme). */
export function TenantsTable({ items }: { items: readonly TenantSummary[] }): ReactElement {
  if (items.length === 0) {
    return <p role="status">Aucun tenant provisionné.</p>;
  }
  return (
    <table className="data-table">
      <caption>Tenants provisionnés</caption>
      <thead>
        <tr>
          <th scope="col">Slug</th>
          <th scope="col">Nom</th>
          <th scope="col">Identifiant (claim tenant)</th>
        </tr>
      </thead>
      <tbody>
        {items.map((t) => (
          <tr key={t.id}>
            <td>{t.slug}</td>
            <td>{t.name}</td>
            <td>
              <code>{t.id}</code>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
