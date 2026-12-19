import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AgentsTable } from '@/components/AgentsTable';
import type { Agent } from '@/lib/types';

const ROWS: Agent[] = [
  { agent_id: 'ag-1', asset_id: 'asset-9', enrolled_at: '2026-12-16T03:40:00Z' },
  { agent_id: 'ag-2', asset_id: null, enrolled_at: '2026-12-17T03:40:00Z' },
];

describe('AgentsTable', () => {
  it('liste les agents enrôlés', () => {
    render(<AgentsTable items={ROWS} />);
    const table = screen.getByRole('table', { name: 'Agents enrôlés' });
    expect(within(table).getByText('ag-1')).toBeInTheDocument();
    expect(within(table).getByText('asset-9')).toBeInTheDocument();
    expect(within(table).getByText('—')).toBeInTheDocument(); // actif non lié
  });

  it('annonce l’état vide', () => {
    render(<AgentsTable items={[]} />);
    expect(screen.getByRole('status')).toHaveTextContent('Aucun agent');
  });
});
