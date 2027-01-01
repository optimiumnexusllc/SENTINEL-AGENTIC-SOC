import { describe, expect, it } from 'vitest';
import { dataSourceCoverage } from '@/lib/datasource-coverage';

describe('dataSourceCoverage (exporté du catalogue)', () => {
  it('reflète le résumé exporté et reste cohérent', () => {
    const cov = dataSourceCoverage();
    expect(cov.sourcesTotal).toBe(cov.bySource.length);
    expect(cov.techniquesTotal).toBeGreaterThan(0);
    // sole_source <= techniques pour chaque source.
    cov.bySource.forEach((r) => {
      expect(r.soleSource).toBeLessThanOrEqual(r.techniques);
      expect(r.soleSource).toBeGreaterThanOrEqual(0);
    });
  });

  it('expose les SPOF et la source la plus critique', () => {
    const cov = dataSourceCoverage();
    const spofFromRows = cov.bySource.filter((r) => r.soleSource > 0).map((r) => r.source).sort();
    expect([...cov.spofSources].sort()).toEqual(spofFromRows);
    expect(cov.mostCritical).not.toBeNull();
    const maxSole = Math.max(...cov.bySource.map((r) => r.soleSource));
    expect(cov.mostCritical?.soleSource).toBe(maxSole);
  });

  it('trie par nombre de techniques décroissant', () => {
    const cov = dataSourceCoverage();
    const counts = cov.bySource.map((r) => r.techniques);
    const sorted = [...counts].sort((a, b) => b - a);
    expect(counts).toEqual(sorted);
  });
});
