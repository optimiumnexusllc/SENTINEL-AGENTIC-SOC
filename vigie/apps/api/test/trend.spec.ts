import { buildScoreTrend } from '../src/dashboard/trend';

const CURRENT = 84;
const LOWER = 73;
const HIGHER = 91;
const PREV_PERIOD = '2026-11';

describe('buildScoreTrend', () => {
  it('monte quand le score courant dépasse la référence', () => {
    const t = buildScoreTrend(CURRENT, LOWER, PREV_PERIOD);
    expect(t.direction).toBe('up');
    expect(t.delta).toBe(CURRENT - LOWER);
    expect(t.previous_period).toBe(PREV_PERIOD);
  });

  it('descend quand le score courant est sous la référence', () => {
    const t = buildScoreTrend(CURRENT, HIGHER, PREV_PERIOD);
    expect(t.direction).toBe('down');
    expect(t.delta).toBe(CURRENT - HIGHER);
  });

  it('est plat à score égal', () => {
    expect(buildScoreTrend(CURRENT, CURRENT, PREV_PERIOD).direction).toBe('flat');
  });

  it('rend none/null sans instantané de référence (jamais un 0 trompeur)', () => {
    const t = buildScoreTrend(CURRENT, null, null);
    expect(t.direction).toBe('none');
    expect(t.delta).toBeNull();
    expect(t.previous_score).toBeNull();
  });
});
