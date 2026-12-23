import { describe, expect, it } from 'vitest';
import { hoursUntil, remainingLabel, stateOf, summarize } from '@/lib/countdown';

const NOW = Date.parse('2026-06-01T00:00:00Z');
const AHEAD_H = 5;
const BEHIND_H = 2;
const TOTAL_DATED = 3;

describe('compte à rebours (fonctions pures)', () => {
  it('calcule des heures signées', () => {
    expect(hoursUntil('2026-06-01T05:00:00Z', NOW)).toBeCloseTo(AHEAD_H);
    expect(hoursUntil('2026-05-31T22:00:00Z', NOW)).toBeCloseTo(-BEHIND_H);
  });

  it('classe l’état par seuils (dépassé / < 24 h / au-delà)', () => {
    expect(stateOf('2026-05-31T23:00:00Z', NOW)).toBe('overdue');
    expect(stateOf('2026-06-01T10:00:00Z', NOW)).toBe('due_soon');
    expect(stateOf('2026-06-05T00:00:00Z', NOW)).toBe('upcoming');
  });

  it('formate le reste en heures puis en jours au-delà de 48 h', () => {
    expect(remainingLabel('2026-06-01T09:00:00Z', NOW)).toBe('dans 9 h');
    expect(remainingLabel('2026-05-31T19:00:00Z', NOW)).toBe('en retard de 5 h');
    expect(remainingLabel('2026-06-04T00:00:00Z', NOW)).toBe('dans 3 j');
  });

  it('résume les comptes et l’échéance la plus proche', () => {
    const s = summarize(
      [
        { deadline: '2026-05-31T23:00:00Z' }, // overdue
        { deadline: '2026-06-01T06:00:00Z' }, // due_soon
        { deadline: '2026-06-10T00:00:00Z' }, // upcoming
        { deadline: null }, // conditionnel, ignoré
      ],
      NOW,
    );
    expect(s).toEqual({ overdue: 1, due_soon: 1, total: TOTAL_DATED, soonest: '2026-05-31T23:00:00Z' });
  });
});
