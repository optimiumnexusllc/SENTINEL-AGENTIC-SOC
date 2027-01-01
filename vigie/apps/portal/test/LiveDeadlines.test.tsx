import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { LiveDeadlines } from '@/components/LiveDeadlines';
import type { OpenDeadlines } from '@/lib/types';

const OPEN_COUNT = 2;
const EMPTY_SUMMARY = { overdue: 0, due_soon: 0, upcoming: 0, next: null };

function data(pending: OpenDeadlines['pending'], summary: OpenDeadlines['summary'] = EMPTY_SUMMARY): OpenDeadlines {
  return { generated_at: '2026-06-01T10:00:00Z', open_incidents: OPEN_COUNT, pending, summary };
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
    const statuses = screen.getAllByRole('status');
    expect(statuses.some((el) => el.textContent?.includes('Aucune échéance réglementaire en cours'))).toBe(true);
  });

  it('affiche la synthèse transverse (prochaine échéance + arriéré) en tête', () => {
    const REMAINING_H = 3;
    render(
      <LiveDeadlines
        data={data(
          [
            {
              incident_ref: 'WZ-1', regime_id: 'NIS2', regime_label: 'NIS2 art. 23', regime_ref: 'NIS2:art_23',
              step: 'early_warning', description: 'Alerte', deadline: '2999-01-01T00:00:00Z', state: 'due_soon', remaining_h: REMAINING_H,
            },
          ],
          { overdue: 1, due_soon: 1, upcoming: 0, next: { regime_label: 'NIS2 art. 23', step: 'early_warning', remaining_h: REMAINING_H, deadline: '2999-01-01T00:00:00Z', incident_ref: 'WZ-1' } },
        )}
      />,
    );
    const hasNext = (txt: string): boolean => txt.includes('Prochaine : NIS2 art. 23 / early_warning dans 3 h');
    expect(screen.getByText(hasNext)).toBeTruthy();
    const hasBacklog = (txt: string): boolean => txt.includes('1 dépassée(s), 1 imminente(s)');
    expect(screen.getByText(hasBacklog)).toBeTruthy();
  });
});
