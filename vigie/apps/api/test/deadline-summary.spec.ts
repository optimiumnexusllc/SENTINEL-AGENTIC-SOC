import { summarizeDeadlines } from '../src/incidents/deadline-summary';
import type { PendingDeadline } from '../src/incidents/incidents.service';

const H2 = 2;
const H3 = 3;
const H5 = 5;

function pd(over: Partial<PendingDeadline>): PendingDeadline {
  return {
    incident_ref: 'INC-1',
    regime_id: 'NIS2',
    regime_label: 'NIS2 art. 23',
    regime_ref: 'NIS2:art_23',
    step: 'early_warning',
    description: 'Alerte',
    deadline: '2027-01-02T00:00:00Z',
    state: 'upcoming',
    remaining_h: H5,
    ...over,
  };
}

describe('summarizeDeadlines', () => {
  it('compte par état et choisit la prochaine non dépassée la plus proche', () => {
    const s = summarizeDeadlines([
      pd({ state: 'overdue', remaining_h: -H2, step: 'notification' }),
      pd({ state: 'upcoming', remaining_h: H5, step: 'final_report' }),
      pd({ state: 'due_soon', remaining_h: H3, step: 'early_warning' }),
    ]);
    expect(s.overdue).toBe(1);
    expect(s.due_soon).toBe(1);
    expect(s.upcoming).toBe(1);
    expect(s.next?.step).toBe('early_warning');
    expect(s.next?.remaining_h).toBe(H3);
  });

  it('n’a pas de « prochaine » quand tout est dépassé', () => {
    const s = summarizeDeadlines([pd({ state: 'overdue', remaining_h: -H2 })]);
    expect(s.overdue).toBe(1);
    expect(s.next).toBeNull();
  });

  it('liste vide -> décompte nul, pas de prochaine', () => {
    const s = summarizeDeadlines([]);
    expect(s.overdue).toBe(0);
    expect(s.due_soon).toBe(0);
    expect(s.upcoming).toBe(0);
    expect(s.next).toBeNull();
  });

  it('ignore une échéance sans timestamp pour la « prochaine »', () => {
    const s = summarizeDeadlines([pd({ state: 'upcoming', deadline: null, remaining_h: undefined })]);
    expect(s.next).toBeNull();
    expect(s.upcoming).toBe(1);
  });
});
