import type { ReactElement } from 'react';
import type { AuditEntry } from '@/lib/types';
import { formatDate } from '@/lib/format';
import { auditLabel } from '@/lib/audit-label';

const EMPTY = '—';
const DETAIL_MAX_LEN = 120;

// Sérialise le détail JSON de façon compacte et bornée (lecture humaine, pas de
// débordement). Jamais d'exception : un détail inattendu retombe sur une chaîne.
function renderDetail(detail: unknown): string {
  if (detail === null || detail === undefined) return EMPTY;
  try {
    const s = JSON.stringify(detail);
    if (s === '{}' || s === undefined) return EMPTY;
    return s.length > DETAIL_MAX_LEN ? `${s.slice(0, DETAIL_MAX_LEN)}…` : s;
  } catch {
    return EMPTY;
  }
}

/**
 * Piste d'audit du tenant (lecture seule). Table sémantique ; la plus récente en
 * tête (tri assuré par l'API). Détail JSON borné pour rester lisible.
 */
export function AuditTrailTable({ items }: { items: readonly AuditEntry[] }): ReactElement {
  if (items.length === 0) {
    return <p role="status">Aucune action enregistrée dans la piste d’audit.</p>;
  }
  return (
    <table className="data-table">
      <caption>Piste d’audit (actions à effet, plus récentes en tête)</caption>
      <thead>
        <tr>
          <th scope="col">Horodatage</th>
          <th scope="col">Acteur</th>
          <th scope="col">Catégorie</th>
          <th scope="col">Action</th>
          <th scope="col">Cible</th>
          <th scope="col">Détail</th>
        </tr>
      </thead>
      <tbody>
        {items.map((e, i) => {
          const labelled = auditLabel(e.action);
          return (
            <tr key={`${e.at}-${i}`}>
              <td>{formatDate(e.at)}</td>
              <td>{e.actor}</td>
              <td>{labelled.category}</td>
              <td>
                {/* Libellé lisible ; le code brut reste en info-bulle pour la fidélité. */}
                <span className="badge" data-tone="info" title={e.action}>
                  {labelled.label}
                </span>
              </td>
              <td>{e.target ?? EMPTY}</td>
              <td><code>{renderDetail(e.detail)}</code></td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
