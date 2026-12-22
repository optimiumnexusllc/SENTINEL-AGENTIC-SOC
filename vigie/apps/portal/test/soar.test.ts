import { describe, expect, it } from 'vitest';
import { canDecide, decisionLabel, decisionTone, stateLabel } from '@/lib/soar';

describe('affichage SOAR', () => {
  it('étiquette et colore les décisions', () => {
    expect(decisionLabel('needs_approval')).toBe('À approuver');
    expect(decisionLabel('blocked')).toBe('Bloqué');
    expect(decisionTone('blocked')).toBe('danger');
    expect(decisionTone('auto')).toBe('neutral');
  });

  it('étiquette les états', () => {
    expect(stateLabel('approved')).toBe('Approuvé');
    expect(stateLabel('proposed')).toBe('Proposé');
  });

  it('n’autorise la décision que pour une action à approuver et proposée', () => {
    expect(canDecide({ decision: 'needs_approval', state: 'proposed' })).toBe(true);
    expect(canDecide({ decision: 'needs_approval', state: 'approved' })).toBe(false);
    expect(canDecide({ decision: 'auto', state: 'proposed' })).toBe(false);
    expect(canDecide({ decision: 'blocked', state: 'proposed' })).toBe(false);
  });
});
