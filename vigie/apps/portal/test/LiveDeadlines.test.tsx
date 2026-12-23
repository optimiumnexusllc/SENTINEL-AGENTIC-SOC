import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LiveDeadlines } from '@/components/LiveDeadlines';
import type { OpenDeadlines } from '@/lib/types';

const OPEN_COUNT = 2;

function data(pending: OpenDeadlines['pending']): OpenDeadlines {
  return { generated_at: '2026-06-01T10:00:00Z', open_incidents: OPEN_COUNT, pending };
}

describe('LiveDeadlines', () => {
  it('dérive l’état du timestamp et place le dépassé en tête', () => {
    render(
      <LiveDeadlines
        data={data([
          {
            incident_ref: 'WZ-UP',
            regime_id: 'CRA',
            regime_label: 'CRA art. 14',
            regime_ref: 'CRA:art_14',
            step: 'early_warning',
            description: 'Alerte',
            deadline: '2999-01-01T00:00:00Z', // très loin -> à venir
            state: 'upcoming',
          },
          {
            incident_ref: 'WZ-OVER',
            regime_id: 'NIS2',
            regime_label: 'NIS2 art. 23',
            regime_ref: 'NIS2:art_23',
            step: 'notification',
            description: 'Notification',
            deadline: '2020-01-01T00:00:00Z', // passé -> en retard
            state: 'upcoming', // l'état serveur est ignoré : recalcul live
          },
        ])}
      />,
    );
    const [, overdueRow, upcomingRow] = screen.getAllByRole('row');
    // la 1re ligne de données est « En retard » (dépassé en tête), la 2e « À venir »
    expect(within(overdueRow as HTMLElement).getByText('En retard')).toBeInTheDocument();
    expect(within(overdueRow as HTMLElement).getByText('WZ-OVER')).toBeInTheDocument();
    expect(within(upcomingRow as HTMLElement).getByText('À venir')).toBeInTheDocument();
  });

  it('ignore les échéances nulles et annonce l’état vide', () => {
    render(
      <LiveDeadlines
        data={data([
          {
            incident_ref: 'WZ-C',
            regime_id: 'X',
            regime_label: 'X',
            regime_ref: 'X',
            step: 's',
            description: 'd',
            deadline: null,
            state: 'upcoming',
          },
        ])}
      />,
    );
    expect(screen.getByRole('status')).toHaveTextContent('Aucune échéance');
  });
});
