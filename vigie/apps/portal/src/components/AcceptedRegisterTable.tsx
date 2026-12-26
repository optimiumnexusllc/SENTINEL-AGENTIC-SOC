import type { ReactElement } from 'react';
import type { AcceptedEntry, AcceptanceStatus } from '@/lib/types';
import { formatDate } from '@/lib/format';

const EMPTY = '—';

// Libellé + tonalité par statut. Le sens est porté par le TEXTE (a11y), la
// couleur n'est qu'un renfort.
const STATUS_META: Record<AcceptanceStatus, { label: string; tone: string }> = {
  active: { label: 'Active', tone: 'ok' },
  expiring_soon: { label: 'Expire bientôt', tone: 'warn' },
  expired: { label: 'Expirée (ré-entrée SLA)', tone: 'danger' },
};

/**
 * Registre des acceptations de risque du tenant (lecture seule). Table sémantique.
 * Trié côté API par échéance croissante : ce qui expire bientôt est en tête.
 */
export function AcceptedRegisterTable({ items }: { items: readonly AcceptedEntry[] }): ReactElement {
  if (items.length === 0) {
    return <p role="status">Aucune acceptation de risque en cours.</p>;
  }
  return (
    <table className="data-table">
      <caption>Acceptations de risque en cours</caption>
      <thead>
        <tr>
          <th scope="col">CVE</th>
          <th scope="col">Composant</th>
          <th scope="col">Justification</th>
          <th scope="col">Approbateur</th>
          <th scope="col">Échéance</th>
          <th scope="col">Statut</th>
        </tr>
      </thead>
      <tbody>
        {items.map((e) => {
          const meta = STATUS_META[e.status];
          return (
            <tr key={e.id}>
              <td>{e.cve ?? EMPTY}</td>
              <td>{e.component ?? EMPTY}</td>
              <td>{e.accepted_reason ?? EMPTY}</td>
              <td>{e.accepted_by ?? EMPTY}</td>
              <td>{formatDate(e.accepted_until)}</td>
              <td>
                <span className="badge" data-tone={meta.tone}>
                  {meta.label}
                </span>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
