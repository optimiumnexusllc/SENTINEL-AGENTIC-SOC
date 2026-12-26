import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { IncidentsTable } from '@/components/IncidentsTable';
import type { Incident } from '@/lib/types';

// La table importe une server action ('use server') : on la neutralise au rendu.
vi.mock('@/app/incidents/actions', () => ({ ackIncidentAction: vi.fn() }));

const COLUMN_COUNT = 6;
const COLUMN_COUNT_WITH_ACK = 7;

const ROWS: Incident[] = [
  { id: 'i1', ref: 'WZ-1', severity: 'S1', status: 'open', aware_at: '2026-12-16T03:40:00Z', created_at: '2026-12-16T03:40:00Z', personal_data: true, high_risk: false },
  { id: 'i2', ref: 'WZ-2', severity: 'S3', status: 'contained', aware_at: '2026-12-16T02:00:00Z', created_at: '2026-12-16T02:00:00Z', personal_data: false, high_risk: false },
];

describe('IncidentsTable', () => {
  it('rend les incidents avec un lien vers le dossier', () => {
    render(<IncidentsTable items={ROWS} />);
    const table = screen.getByRole('table', { name: 'Incidents' });
    expect(within(table).getByText('WZ-1')).toBeInTheDocument();
    const links = within(table).getAllByRole('link', { name: 'Dossier réglementaire' });
    expect(links.some((l) => l.getAttribute('href') === '/incidents/i1/notification')).toBe(true);
    expect(within(table).getByText('Oui')).toBeInTheDocument(); // données personnelles
  });

  it('annonce l’état vide via role=status', () => {
    render(<IncidentsTable items={[]} />);
    expect(screen.getByRole('status')).toHaveTextContent('Aucun incident');
  });

  it('n’expose pas l’acquittement sans le droit (canAck=false)', () => {
    render(<IncidentsTable items={ROWS} />);
    const table = screen.getByRole('table');
    expect(within(table).getAllByRole('columnheader')).toHaveLength(COLUMN_COUNT);
    expect(screen.queryByRole('button', { name: 'Acquitter' })).not.toBeInTheDocument();
  });

  it('offre « Acquitter » aux responders, seulement sur un incident ouvert', () => {
    render(<IncidentsTable items={ROWS} canAck />);
    const table = screen.getByRole('table');
    expect(within(table).getAllByRole('columnheader')).toHaveLength(COLUMN_COUNT_WITH_ACK);
    // WZ-1 est 'open' -> bouton ; WZ-2 'contained' -> pas de bouton.
    expect(screen.getAllByRole('button', { name: 'Acquitter' })).toHaveLength(1);
  });
});
