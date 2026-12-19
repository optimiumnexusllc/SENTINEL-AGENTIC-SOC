import { describe, expect, it } from 'vitest';
import { deadlineLabel, deadlineTone } from '@/lib/notification';

describe('états d’échéance réglementaire', () => {
  it('étiquette chaque état', () => {
    expect(deadlineLabel('overdue')).toBe('En retard');
    expect(deadlineLabel('due_soon')).toBe('Imminent');
    expect(deadlineLabel('upcoming')).toBe('À venir');
    expect(deadlineLabel('conditional')).toBe('Conditionnel');
  });

  it('mappe un tone sémantique (en retard = danger)', () => {
    expect(deadlineTone('overdue')).toBe('danger');
    expect(deadlineTone('due_soon')).toBe('warning');
    expect(deadlineTone('upcoming')).toBe('neutral');
  });
});
