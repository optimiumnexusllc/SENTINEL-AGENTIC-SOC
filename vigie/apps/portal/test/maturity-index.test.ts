import { describe, expect, it } from 'vitest';
import { maturityIndexView } from '@/lib/maturity-index';

const FULL = 100;

describe('maturityIndexView (exporté du catalogue)', () => {
  it('expose un score borné, une lettre et les axes pondérés', () => {
    const m = maturityIndexView();
    expect(m.score).toBeGreaterThanOrEqual(0);
    expect(m.score).toBeLessThanOrEqual(FULL);
    // La lettre est l'une des notes A..F (ex. "A" accepte, "Z" rejete).
    expect(['A', 'B', 'C', 'D', 'F']).toContain(m.grade);
    expect(m.axes.length).toBeGreaterThan(0);
    m.axes.forEach((a) => {
      expect(a.pct).toBeGreaterThanOrEqual(0);
      expect(a.pct).toBeLessThanOrEqual(FULL);
      expect(a.label.length).toBeGreaterThan(0);
    });
  });
});
