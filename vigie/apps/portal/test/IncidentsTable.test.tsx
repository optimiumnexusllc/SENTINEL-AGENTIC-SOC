import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { IncidentsTable } from '@/components/IncidentsTable';
import type { Incident } from '@/lib/types';

const ROWS: Incident[] = [
  { id: 'i1', ref: 'WZ-1', severity: 'S1', status: 'open', aware_at: '2026-12-16T03:40:00Z', created_at: '2026-12-16T03:40:00Z', personal_data: true, high_risk: false },
];

describe('IncidentsTable', () => {
  it('rend les incidents avec un lien vers le dossier', () => {
    render(<IncidentsTable items={ROWS} />);
    const table = screen.getByRole('table', { name: 'Incidents' });
    expect(within(table).getByText('WZ-1')).toBeInTheDocument();
    const link = within(table).getByRole('link', { name: 'Dossier réglementaire' });
    expect(link).toHaveAttribute('href', '/incidents/i1/notification');
    expect(within(table).getByText('Oui')).toBeInTheDocument(); // données personnelles
  });

  it('annonce l’état vide via role=status', () => {
    render(<IncidentsTable items={[]} />);
    expect(screen.getByRole('status')).toHaveTextContent('Aucun incident');
  });
});
