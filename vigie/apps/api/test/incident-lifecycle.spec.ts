import {
  resolutionMinutesFor,
  resolutionStatus,
  summarizeLifecycle,
  parseAssignee,
  type LifecycleRow,
} from '../src/incidents/incident-lifecycle';

const NOW = Date.parse('2026-06-01T12:00:00.000Z');
const MS_PER_MINUTE = 60_000;
const RES_S1 = 240;
const RES_FALLBACK = 4320;
const MTTA_EXPECTED = 30;
const MTTR_EXPECTED = 120;
const TWO = 2;

function at(deltaMin: number): string {
  return new Date(NOW + deltaMin * MS_PER_MINUTE).toISOString();
}

function row(over: Partial<LifecycleRow>): LifecycleRow {
  return {
    aware_at: at(-MTTR_EXPECTED),
    acknowledged_at: null,
    resolution_due: at(RES_S1),
    resolved_at: null,
    status: 'open',
    assigned_to: null,
    ...over,
  };
}

describe('resolutionMinutesFor', () => {
  it('rend le délai par gravité et un repli pour une gravité inconnue', () => {
    expect(resolutionMinutesFor('S1')).toBe(RES_S1);
    expect(resolutionMinutesFor('S9')).toBe(RES_FALLBACK);
  });
});

describe('resolutionStatus', () => {
  it('resolved dès qu’un horodatage de résolution existe', () => {
    expect(resolutionStatus(at(-RES_S1), at(-TWO), 'open', NOW)).toBe('resolved');
  });
  it('overdue quand l’échéance est passée et non résolu', () => {
    expect(resolutionStatus(at(-TWO), null, 'open', NOW)).toBe('overdue');
  });
  it('due_soon dans la fenêtre proche', () => {
    expect(resolutionStatus(at(MTTA_EXPECTED), null, 'open', NOW)).toBe('due_soon');
  });
  it('closed quand clos sans résolution explicite', () => {
    expect(resolutionStatus(at(-TWO), null, 'closed', NOW)).toBe('closed');
  });
  it('on_track sans échéance', () => {
    expect(resolutionStatus(null, null, 'open', NOW)).toBe('on_track');
  });
});

describe('summarizeLifecycle', () => {
  it('calcule MTTA et MTTR comme moyennes en minutes', () => {
    const s = summarizeLifecycle(
      [row({ aware_at: at(-MTTR_EXPECTED), acknowledged_at: at(-MTTR_EXPECTED + MTTA_EXPECTED), resolved_at: at(0), status: 'closed' })],
      NOW,
    );
    expect(s.mtta_minutes).toBe(MTTA_EXPECTED);
    expect(s.mttr_minutes).toBe(MTTR_EXPECTED);
    expect(s.resolved).toBe(1);
  });

  it('rend null (pas 0) quand aucun échantillon MTTA/MTTR', () => {
    const s = summarizeLifecycle([row({})], NOW);
    expect(s.mtta_minutes).toBeNull();
    expect(s.mttr_minutes).toBeNull();
  });

  it('compte les résolutions en dépassement et les non-assignés', () => {
    const s = summarizeLifecycle(
      [
        row({ resolution_due: at(-TWO), assigned_to: null }),
        row({ resolution_due: at(-TWO), assigned_to: 'u-analyste' }),
      ],
      NOW,
    );
    expect(s.resolution_overdue).toBe(TWO);
    expect(s.unassigned_open).toBe(1);
    expect(s.assigned_open).toBe(1);
  });

  it('ignore un acquittement antérieur à la prise de conscience (échantillon invalide)', () => {
    const s = summarizeLifecycle([row({ aware_at: at(0), acknowledged_at: at(-MTTA_EXPECTED) })], NOW);
    expect(s.mtta_minutes).toBeNull();
  });
});

describe('parseAssignee', () => {
  it('accepte un identifiant non vide et le normalise', () => {
    expect(parseAssignee('  u-123  ')).toBe('u-123');
  });
  it('rejette vide ou non-chaîne', () => {
    expect(() => parseAssignee('')).toThrow();
    expect(() => parseAssignee(null)).toThrow();
  });
});
