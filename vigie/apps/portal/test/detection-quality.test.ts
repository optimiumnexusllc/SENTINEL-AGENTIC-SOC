import { describe, expect, it } from 'vitest';
import { detectionQualityView } from '@/lib/detection-quality';

const PCT_FULL = 100;

describe('detectionQualityView (exporté du catalogue)', () => {
  it('reflète le JSON exporté et reste cohérent', () => {
    const q = detectionQualityView();
    expect(q.complete + q.detectionOnly + q.sourceless).toBe(q.techniquesTotal);
    expect(q.techniquesTotal).toBeGreaterThan(0);
    expect(q.completenessPct).toBeGreaterThanOrEqual(0);
    expect(q.completenessPct).toBeLessThanOrEqual(PCT_FULL);
  });

  it('expose les techniques à outiller (listes, même vides)', () => {
    const q = detectionQualityView();
    expect(Array.isArray(q.detectionOnlyTechniques)).toBe(true);
    expect(q.detectionOnlyTechniques.length).toBe(q.detectionOnly);
    expect(q.sourcelessTechniques.length).toBe(q.sourceless);
  });
});
