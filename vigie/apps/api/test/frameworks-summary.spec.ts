import { frameworksSummary } from '../src/compliance/frameworks-summary';
import { nis2MeasuresCoverage } from '../src/compliance/nis2-measures';
import { doraMeasuresCoverage } from '../src/compliance/dora-measures';
import { craMeasuresCoverage } from '../src/compliance/cra-measures';

const THREE = 3;
const HUNDRED = 100;

describe('synthèse multi-cadres de couverture', () => {
  it('liste un résumé par cadre (NIS2 + DORA + CRA) avec un taux de couverture cohérent', () => {
    const s = frameworksSummary();
    expect(s.frameworks).toHaveLength(THREE);
    const names = s.frameworks.map((f) => f.framework);
    expect(names).toEqual(['NIS2', 'DORA', 'CRA']);
    s.frameworks.forEach((f) => {
      expect(f.covered + f.partial + f.out_of_scope).toBe(f.total);
      expect(f.coverage_pct).toBe(Math.round((f.covered / f.total) * HUNDRED));
      expect(f.coverage_pct).toBeGreaterThanOrEqual(0);
      expect(f.coverage_pct).toBeLessThanOrEqual(HUNDRED);
    });
  });

  it('consolide le total comme la somme des cadres', () => {
    const s = frameworksSummary();
    const n = nis2MeasuresCoverage().summary;
    const d = doraMeasuresCoverage().summary;
    const c = craMeasuresCoverage().summary;
    expect(s.overall.covered).toBe(n.covered + d.covered + c.covered);
    expect(s.overall.partial).toBe(n.partial + d.partial + c.partial);
    expect(s.overall.out_of_scope).toBe(n.out_of_scope + d.out_of_scope + c.out_of_scope);
    expect(s.overall.total).toBe(n.total + d.total + c.total);
  });

  it('les priorités sont exactement les mesures partielles, attribuées à leur cadre', () => {
    const s = frameworksSummary();
    expect(s.priorities).toHaveLength(s.overall.partial);
    s.priorities.forEach((p) => {
      expect(['NIS2', 'DORA', 'CRA']).toContain(p.framework);
      expect(p.ref.length).toBeGreaterThan(0);
      expect(p.title.length).toBeGreaterThan(0);
      // Feuille de route : chaque priorité (mesure partielle) porte une étape concrète.
      expect((p.path ?? '').length).toBeGreaterThan(0);
    });
    // Aucune mesure couverte ou hors périmètre n'apparaît dans les priorités.
    const partialRefs = new Set(
      [...nis2MeasuresCoverage().measures, ...doraMeasuresCoverage().measures, ...craMeasuresCoverage().measures]
        .filter((m) => m.status === 'partial')
        .map((m) => m.ref),
    );
    s.priorities.forEach((p) => expect(partialRefs.has(p.ref)).toBe(true));
  });
});
