import { summarizeRemediation, parseAssignee, type RemediationRow } from '../src/vulnerabilities/remediation';

const NOW = Date.parse('2026-06-01T12:00:00.000Z');
const MS_PER_MINUTE = 60_000;
const MTTR_A = 120;
const MTTR_B = 240;
const MTTR_MEAN = 180;
const TWO = 2;

function at(deltaMin: number): string {
  return new Date(NOW + deltaMin * MS_PER_MINUTE).toISOString();
}

function row(over: Partial<RemediationRow>): RemediationRow {
  return { created_at: at(-MTTR_A), fixed_at: null, state: 'open', assigned_to: null, ...over };
}

describe('summarizeRemediation', () => {
  it('calcule le MTTR comme moyenne découverte → correction (minutes)', () => {
    const s = summarizeRemediation(
      [
        row({ created_at: at(-MTTR_A), fixed_at: at(0), state: 'resolved' }),
        row({ created_at: at(-MTTR_B), fixed_at: at(0), state: 'resolved' }),
      ],
      NOW,
    );
    expect(s.mttr_minutes).toBe(MTTR_MEAN);
    expect(s.remediated).toBe(TWO);
    expect(s.open).toBe(0);
  });

  it('rend null (pas 0) quand aucune remédiation', () => {
    expect(summarizeRemediation([row({})], NOW).mttr_minutes).toBeNull();
  });

  it('compte les ouvertes assignées et non assignées, ignore accepted/resolved', () => {
    const s = summarizeRemediation(
      [
        row({ assigned_to: null, state: 'open' }),
        row({ assigned_to: 'u-op', state: 'in_progress' }),
        row({ state: 'accepted' }),
        row({ state: 'resolved', fixed_at: at(0) }),
      ],
      NOW,
    );
    expect(s.open).toBe(TWO);
    expect(s.unassigned_open).toBe(1);
    expect(s.assigned_open).toBe(1);
  });

  it('ignore un fixed_at antérieur à la découverte (échantillon invalide)', () => {
    const s = summarizeRemediation([row({ created_at: at(0), fixed_at: at(-MTTR_A), state: 'resolved' })], NOW);
    expect(s.mttr_minutes).toBeNull();
    expect(s.remediated).toBe(1);
  });
});

describe('parseAssignee', () => {
  it('normalise un identifiant valide', () => {
    expect(parseAssignee('  op-9 ')).toBe('op-9');
  });
  it('rejette vide ou non-chaîne', () => {
    expect(() => parseAssignee('')).toThrow();
    expect(() => parseAssignee(undefined)).toThrow();
  });
});
