import { describe, expect, it } from 'vitest';
import { soonestDeadlineByRef, deadlineBadge, regulatorySummary } from '@/lib/reg-deadline';
import type { PendingDeadline } from '@/lib/types';

const REMAIN_18 = 18;
const REMAIN_60 = 60;
const EXPECTED_REFS = 2;

function pd(partial: Partial<PendingDeadline>): PendingDeadline {
  return {
    incident_ref: 'INC-1',
    regime_id: 'gdpr',
    regime_label: 'RGPD',
    regime_ref: 'art. 33',
    step: 'notify_authority',
    description: 'Notifier la CNIL',
    deadline: '2026-12-30T00:00:00.000Z',
    state: 'due_soon',
    ...partial,
  };
}

describe('soonestDeadlineByRef', () => {
  it('retient, par incident, l’échéance la plus urgente (état prioritaire sur le temps restant)', () => {
    const map = soonestDeadlineByRef([
      pd({ incident_ref: 'INC-1', state: 'due_soon', remaining_h: REMAIN_18 }),
      pd({ incident_ref: 'INC-1', state: 'overdue', remaining_h: undefined }),
      pd({ incident_ref: 'INC-2', state: 'upcoming', remaining_h: REMAIN_60 }),
    ]);
    expect(map.size).toBe(EXPECTED_REFS);
    expect(map.get('INC-1')?.state).toBe('overdue'); // dépassé > proche
    expect(map.get('INC-2')?.state).toBe('upcoming');
  });

  it('à état égal, retient le temps restant le plus court', () => {
    const map = soonestDeadlineByRef([
      pd({ state: 'due_soon', remaining_h: REMAIN_60 }),
      pd({ state: 'due_soon', remaining_h: REMAIN_18 }),
    ]);
    expect(map.get('INC-1')?.remaining_h).toBe(REMAIN_18);
  });

  it('série vide → carte vide (aucune échéance inventée)', () => {
    expect(soonestDeadlineByRef([]).size).toBe(0);
  });
});

describe('regulatorySummary', () => {
  const TWO = 2;
  const ONE = 1;

  it('compte les échéances dépassées et proches (ignore les autres états)', () => {
    const s = regulatorySummary([
      pd({ state: 'overdue' }),
      pd({ state: 'overdue' }),
      pd({ state: 'due_soon' }),
      pd({ state: 'upcoming' }),
      pd({ state: 'conditional' }),
    ]);
    expect(s.overdue).toBe(TWO);
    expect(s.dueSoon).toBe(ONE);
  });

  it('série vide → aucun compte (0, 0)', () => {
    expect(regulatorySummary([])).toEqual({ overdue: 0, dueSoon: 0 });
  });
});

describe('deadlineBadge', () => {
  it('porte le sens dans le texte : régime, article, état et heures restantes', () => {
    const badge = deadlineBadge(pd({ state: 'overdue', remaining_h: undefined }));
    expect(badge.tone).toBe('overdue');
    expect(badge.label).toBe('art. 33 — Notification en retard');
    expect(badge.srText).toBe('RGPD, art. 33 : Notification en retard');
  });

  it('inclut les heures restantes quand elles sont connues', () => {
    const badge = deadlineBadge(pd({ state: 'due_soon', remaining_h: REMAIN_18 }));
    expect(badge.srText).toContain('18 h restantes');
  });
});
