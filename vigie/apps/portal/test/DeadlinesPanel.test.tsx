import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DeadlinesPanel } from '@/components/DeadlinesPanel';
import type { OpenDeadlines } from '@/lib/types';

const OPEN_COUNT = 2;
const REMAIN_OVERDUE = -5;
const REMAIN_UPCOMING = 40;

function data(empty: boolean): OpenDeadlines {
  return {
    generated_at: '2026-06-01T10:00:00Z',
    open_incidents: OPEN_COUNT,
    pending: empty
      ? []
      : [
          {
            incident_ref: 'WZ-1',
            regime_id: 'NIS2_art23',
            regime_label: 'NIS2 art. 23',
            regime_ref: 'NIS2:art_23',
            step: 'notification',
            description: 'Notification 72 h',
            deadline: '2026-06-02T10:00:00Z',
            state: 'overdue',
            remaining_h: REMAIN_OVERDUE,
          },
          {
            incident_ref: 'WZ-2',
            regime_id: 'CRA_art14',
            regime_label: 'CRA art. 14',
            regime_ref: 'CRA:art_14',
            step: 'early_warning',
            description: 'Alerte 24 h',
            deadline: '2026-06-03T10:00:00Z',
            state: 'upcoming',
            remaining_h: REMAIN_UPCOMING,
          },
        ],
  };
}

describe('DeadlinesPanel', () => {
  it('liste les échéances avec état et reste', () => {
    render(<DeadlinesPanel data={data(false)} />);
    const table = screen.getByRole('table');
    expect(within(table).getByText('En retard')).toBeInTheDocument();
    expect(within(table).getByText('WZ-1')).toBeInTheDocument();
    expect(within(table).getByText((t) => t.includes('en retard de 5 h'))).toBeInTheDocument();
    expect(within(table).getByText((t) => t.includes('dans 40 h'))).toBeInTheDocument();
  });

  it('annonce l’absence d’échéance', () => {
    render(<DeadlinesPanel data={data(true)} />);
    expect(screen.getByRole('status')).toHaveTextContent('Aucune échéance');
  });
});
