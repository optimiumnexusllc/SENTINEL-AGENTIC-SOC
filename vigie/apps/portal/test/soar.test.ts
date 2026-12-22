import { describe, expect, it } from 'vitest';
import { canDecide, decisionLabel, decisionProvenance, decisionTone, stateLabel } from '@/lib/soar';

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

  it('expose l’attribution d’une décision (4-eyes), null si non décidée', () => {
    expect(decisionProvenance({ state: 'proposed', decided_by: null, decided_at: null })).toBeNull();
    // décidée mais sans traces complètes => null (pas d’attribution inventée)
    expect(decisionProvenance({ state: 'approved', decided_by: null, decided_at: '2026-06-01T00:00:00Z' })).toBeNull();
    expect(decisionProvenance({ state: 'approved', decided_by: 'u-9', decided_at: '2026-06-01T10:00:00Z' })).toEqual({
      verb: 'Approuvé',
      by: 'u-9',
      at: '2026-06-01T10:00:00Z',
    });
  });
});
