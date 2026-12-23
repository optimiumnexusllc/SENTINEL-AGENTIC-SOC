import type { ReactElement } from 'react';
import type { PlatformComplianceOverview, TenantComplianceRow } from '@/lib/types';

function count(value: number | null): string {
  return value === null ? '—' : String(value);
}

function rowClass(r: TenantComplianceRow): string {
  if (r.overdue !== null && r.overdue > 0) return 'parc-overdue';
  if (r.due_soon !== null && r.due_soon > 0) return 'parc-due';
  return '';
}

/** Vue plateforme : posture de conformité agrégée par tenant. */
export function ParcComplianceTable({ data }: { data: PlatformComplianceOverview }): ReactElement {
  if (data.tenants.length === 0) {
    return <p role="status">Aucun tenant provisionné.</p>;
  }
  return (
    <>
      <p>
        <strong>{data.totals.tenants}</strong> tenant(s) · <strong>{data.totals.declared}</strong> déclaré(s) ·{' '}
        <strong>{data.totals.overdue}</strong> échéance(s) en retard · <strong>{data.totals.due_soon}</strong> bientôt
        due(s).
      </p>
      <table className="data-table">
        <caption>Posture de conformité du parc</caption>
        <thead>
          <tr>
            <th scope="col">Tenant</th>
            <th scope="col">Profil</th>
            <th scope="col">Régimes applicables</th>
            <th scope="col">En retard</th>
            <th scope="col">Bientôt dues</th>
          </tr>
        </thead>
        <tbody>
          {data.tenants.map((r) => (
            <tr key={r.id} className={rowClass(r)}>
              <td>{r.slug}</td>
              <td>{r.declared ? 'Déclaré' : 'Non déclaré'}</td>
              <td>{r.applicable_regimes}</td>
              <td>{r.deadlines_available ? count(r.overdue) : 'n/d'}</td>
              <td>{r.deadlines_available ? count(r.due_soon) : 'n/d'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </>
  );
}
