import { nis2MeasuresCoverage } from '../src/compliance/nis2-measures';

const EXPECTED_MEASURES = 10;
const STATUSES = ['covered', 'partial', 'out_of_scope'];

describe('couverture des mesures NIS2 (art. 21.2)', () => {
  it('expose les 10 mesures a..j, chacune bien formée', () => {
    const cov = nis2MeasuresCoverage();
    expect(cov.framework).toBe('NIS2');
    expect(cov.article).toBe('art. 21(2)');
    expect(cov.url).toContain('eli/dir/2022/2555');
    expect(cov.measures).toHaveLength(EXPECTED_MEASURES);
    const points = cov.measures.map((m) => m.point);
    expect(points).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j']);
    cov.measures.forEach((m) => {
      expect(STATUSES).toContain(m.status);
      expect(m.title.length).toBeGreaterThan(0);
    });
  });

  it('le résumé est dérivé des mesures (cohérent, aucun compte en dur)', () => {
    const cov = nis2MeasuresCoverage();
    const count = (s: string): number => cov.measures.filter((m) => m.status === s).length;
    expect(cov.summary.covered).toBe(count('covered'));
    expect(cov.summary.partial).toBe(count('partial'));
    expect(cov.summary.out_of_scope).toBe(count('out_of_scope'));
    expect(cov.summary.total).toBe(cov.measures.length);
    expect(cov.summary.covered + cov.summary.partial + cov.summary.out_of_scope).toBe(EXPECTED_MEASURES);
  });

  it('honnêteté : une mesure couverte cite au moins un contrôle ; une mesure hors périmètre n’en cite aucun et s’explique', () => {
    nis2MeasuresCoverage().measures.forEach((m) => {
      if (m.status === 'out_of_scope') {
        expect(m.controls).toHaveLength(0);
        expect(m.note?.length ?? 0).toBeGreaterThan(0);
      } else {
        expect(m.controls.length).toBeGreaterThan(0);
      }
    });
  });

  it('mappe la gestion des incidents (b) sur le cycle de vie + SOAR, et la formation (g) hors périmètre', () => {
    const cov = nis2MeasuresCoverage();
    const b = cov.measures.find((m) => m.point === 'b');
    expect(b?.status).toBe('covered');
    expect(b?.controls.some((c) => c.includes('SLA'))).toBe(true);
    const g = cov.measures.find((m) => m.point === 'g');
    expect(g?.status).toBe('out_of_scope');
  });
});
