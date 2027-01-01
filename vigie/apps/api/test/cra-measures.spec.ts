import { craMeasuresCoverage } from '../src/compliance/cra-measures';

const STATUSES = ['covered', 'partial', 'out_of_scope'];

describe('couverture des exigences essentielles CRA (Annexe I)', () => {
  it('expose les exigences essentielles pertinentes, chacune bien formée et citée', () => {
    const cov = craMeasuresCoverage();
    expect(cov.framework).toBe('CRA');
    expect(cov.url).toContain('eli/reg/2024/2847');
    expect(cov.measures.length).toBeGreaterThan(0);
    cov.measures.forEach((m) => {
      expect(STATUSES).toContain(m.status);
      expect(m.title.length).toBeGreaterThan(0);
      // Références de l'Annexe I : Partie I (I.x) ou Partie II (II.x).
      expect(m.ref.startsWith('I.') || m.ref.startsWith('II.')).toBe(true);
    });
  });

  it('résumé dérivé cohérent ; la journalisation (I.2(l)) est couverte par le SIEM', () => {
    const cov = craMeasuresCoverage();
    const count = (s: string): number => cov.measures.filter((m) => m.status === s).length;
    expect(cov.summary.covered).toBe(count('covered'));
    expect(cov.summary.covered + cov.summary.partial + cov.summary.out_of_scope).toBe(cov.measures.length);
    const logging = cov.measures.find((m) => m.ref === 'I.2(l)');
    expect(logging?.status).toBe('covered');
  });

  it('honnêteté : la divulgation coordonnée (II.5) est hors périmètre, avec une note', () => {
    const cov = craMeasuresCoverage();
    const disclosure = cov.measures.find((m) => m.ref === 'II.5');
    expect(disclosure?.status).toBe('out_of_scope');
    expect(disclosure?.controls).toHaveLength(0);
    expect(disclosure?.note?.length ?? 0).toBeGreaterThan(0);
  });
});
