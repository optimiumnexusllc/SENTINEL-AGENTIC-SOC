import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ParcComplianceTable } from '@/components/ParcComplianceTable';
import type { PlatformComplianceOverview } from '@/lib/types';

const APPLICABLE = 3;
const OVERDUE = 2;
const TENANTS = 2;

const DATA: PlatformComplianceOverview = {
  generated_at: '2026-06-01T10:00:00Z',
  totals: { tenants: TENANTS, declared: 1, overdue: OVERDUE, due_soon: 0, issued: 1, archived: 0 },
  tenants: [
    {
      id: 'a',
      slug: 'acme',
      name: 'Acme',
      declared: true,
      applicable_regimes: APPLICABLE,
      overdue: OVERDUE,
      due_soon: 0,
      deadlines_available: true,
      last_issued_at: '2026-06-01T09:00:00Z', // émis mais non archivé
      last_signed: true,
      last_timestamped: false,
      last_archived: false,
    },
    {
      id: 'b',
      slug: 'globex',
      name: 'Globex',
      declared: false,
      applicable_regimes: 0,
      overdue: null,
      due_soon: null,
      deadlines_available: false,
      last_issued_at: null, // jamais émis
      last_signed: null,
      last_timestamped: null,
      last_archived: null,
    },
  ],
};

describe('ParcComplianceTable', () => {
  it('affiche totaux et lignes par tenant, et n/d si échéances indisponibles', () => {
    render(<ParcComplianceTable data={DATA} />);
    const table = screen.getByRole('table', { name: 'Posture de conformité du parc' });
    const acme = within(table).getByText('acme').closest('tr') as HTMLElement;
    expect(within(acme).getByText('Déclaré')).toBeInTheDocument();
    expect(within(acme).getByText(String(OVERDUE))).toBeInTheDocument();
    expect(within(acme).getByText('Non archivé')).toBeInTheDocument(); // émis mais pas mis à l'abri
    const globex = within(table).getByText('globex').closest('tr') as HTMLElement;
    expect(within(globex).getByText('Non déclaré')).toBeInTheDocument();
    expect(within(globex).getAllByText('n/d').length).toBeGreaterThan(0);
    expect(within(globex).getByText('Jamais émis')).toBeInTheDocument();
  });

  it('annonce un parc vide', () => {
    render(
      <ParcComplianceTable
        data={{ generated_at: '2026-06-01T10:00:00Z', totals: { tenants: 0, declared: 0, overdue: 0, due_soon: 0, issued: 0, archived: 0 }, tenants: [] }}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Aucun tenant');
  });
});
