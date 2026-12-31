import { doraMeasuresCoverage } from '../src/compliance/dora-measures';

const EXPECTED_MEASURES = 8;
const STATUSES = ['covered', 'partial', 'out_of_scope'];

describe('couverture des exigences DORA (chap. II)', () => {
  it('expose les exigences TIC pertinentes, chacune bien formée et citée', () => {
    const cov = doraMeasuresCoverage();
    expect(cov.framework).toBe('DORA');
    expect(cov.url).toContain('eli/reg/2022/2554');
    expect(cov.measures).toHaveLength(EXPECTED_MEASURES);
    const refs = cov.measures.map((m) => m.ref);
    expect(refs).toContain('art. 10'); // Detection
    expect(refs).toContain('art. 17'); // ICT incident management
    cov.measures.forEach((m) => {
      expect(STATUSES).toContain(m.status);
      expect(m.ref.startsWith('art. ')).toBe(true);
      expect(m.title.length).toBeGreaterThan(0);
    });
  });

  it('le résumé est dérivé des mesures (cohérent) et la détection (art. 10) est couverte', () => {
    const cov = doraMeasuresCoverage();
    const count = (s: string): number => cov.measures.filter((m) => m.status === s).length;
    expect(cov.summary.covered).toBe(count('covered'));
    expect(cov.summary.covered + cov.summary.partial + cov.summary.out_of_scope).toBe(EXPECTED_MEASURES);
    const detection = cov.measures.find((m) => m.ref === 'art. 10');
    expect(detection?.status).toBe('covered');
    expect(detection?.controls.length).toBeGreaterThan(0);
  });

  it('honnêteté : toute mesure non couverte porte une note explicative', () => {
    doraMeasuresCoverage().measures.forEach((m) => {
      if (m.status !== 'covered') {
        expect(m.note?.length ?? 0).toBeGreaterThan(0);
      }
    });
  });
});
