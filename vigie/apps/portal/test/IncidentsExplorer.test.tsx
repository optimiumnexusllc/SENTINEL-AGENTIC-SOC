import { render, screen, within, fireEvent } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { IncidentsExplorer, natureCounts } from '@/components/IncidentsExplorer';
import type { BreachNature, Incident } from '@/lib/types';

vi.mock('@/app/incidents/actions', () => ({ ackIncidentAction: vi.fn() }));

const CONF_COUNT = 2;
const AVAIL_COUNT = 1;

function inc(ref: string, nature: BreachNature): Incident {
  return {
    id: ref, ref, severity: 'S2', status: 'open', aware_at: null,
    created_at: '2026-12-16T02:00:00Z', personal_data: nature !== null, high_risk: false,
    breach_nature: nature,
  };
}

const ITEMS: Incident[] = [
  inc('C-1', 'confidentiality'),
  inc('C-2', 'confidentiality'),
  inc('A-1', 'availability'),
  inc('N-1', null),
];

describe('natureCounts', () => {
  it('compte par nature et ignore les natures indéterminées', () => {
    const c = natureCounts(ITEMS);
    expect(c.confidentiality).toBe(CONF_COUNT);
    expect(c.availability).toBe(AVAIL_COUNT);
    expect(c.integrity).toBe(0);
  });
});

describe('IncidentsExplorer', () => {
  it('n’offre un filtre que pour les natures présentes (pas d’intégrité ici)', () => {
    render(<IncidentsExplorer items={ITEMS} />);
    const group = screen.getByRole('group', { name: "Filtrer par nature d'atteinte" });
    expect(within(group).getByText('Confidentialité (2)')).toBeInTheDocument();
    expect(within(group).getByText('Disponibilité (1)')).toBeInTheDocument();
    expect(within(group).queryByText('Intégrité (0)')).toBeNull();
  });

  it('filtre les lignes à la sélection d’une nature', () => {
    render(<IncidentsExplorer items={ITEMS} />);
    fireEvent.click(screen.getByText('Disponibilité (1)'));
    const table = screen.getByRole('table');
    expect(within(table).getByText('A-1')).toBeInTheDocument();
    expect(within(table).queryByText('C-1')).toBeNull();
    expect(within(table).queryByText('N-1')).toBeNull();
  });
});
