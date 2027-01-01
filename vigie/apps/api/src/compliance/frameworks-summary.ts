// SYNTHESE MULTI-CADRES de couverture (NIS2 + DORA) — capstone conformite. Agrege les
// couvertures par cadre (measures-coverage) en une vue d'ensemble : taux de couverture par
// cadre, total consolide, et les mesures PARTIELLES a combler en priorite (ni les couvertes
// ni les hors-perimetre : les partielles sont les gains les plus proches). Pur, sans E/S,
// derive des memes catalogues que les endpoints detailles (source unique).

import { nis2MeasuresCoverage } from './nis2-measures';
import { doraMeasuresCoverage } from './dora-measures';
import { craMeasuresCoverage } from './cra-measures';
import type { FrameworkCoverage } from './measures-coverage';

const PARTIAL = 'partial';
const ROUND = 100;

export interface FrameworkSummaryRow {
  readonly framework: string;
  readonly article: string;
  readonly url: string;
  readonly covered: number;
  readonly partial: number;
  readonly out_of_scope: number;
  readonly total: number;
  readonly coverage_pct: number; // couverts / total, en % entier (0..100)
}

export interface PriorityMeasure {
  readonly framework: string;
  readonly ref: string;
  readonly title: string;
  // Étape concrète pour passer à « couverte » (feuille de route), si renseignée.
  readonly path?: string;
}

export interface FrameworksSummary {
  readonly frameworks: readonly FrameworkSummaryRow[];
  readonly overall: { readonly covered: number; readonly partial: number; readonly out_of_scope: number; readonly total: number };
  readonly priorities: readonly PriorityMeasure[];
}

function coveragePct(covered: number, total: number): number {
  return total === 0 ? 0 : Math.round((covered / total) * ROUND);
}

function row(cov: FrameworkCoverage): FrameworkSummaryRow {
  const s = cov.summary;
  return {
    framework: cov.framework,
    article: cov.article,
    url: cov.url,
    covered: s.covered,
    partial: s.partial,
    out_of_scope: s.out_of_scope,
    total: s.total,
    coverage_pct: coveragePct(s.covered, s.total),
  };
}

function prioritiesOf(cov: FrameworkCoverage): readonly PriorityMeasure[] {
  return cov.measures
    .filter((m) => m.status === PARTIAL)
    .map((m) => ({ framework: cov.framework, ref: m.ref, title: m.title, path: m.path }));
}

/** Synthese consolidee des cadres couverts (NIS2 art. 21.2 + DORA chap. II). */
export function frameworksSummary(): FrameworksSummary {
  const coverages: readonly FrameworkCoverage[] = [
    nis2MeasuresCoverage(),
    doraMeasuresCoverage(),
    craMeasuresCoverage(),
  ];
  const frameworks = coverages.map(row);
  const overall = frameworks.reduce(
    (acc, f) => ({
      covered: acc.covered + f.covered,
      partial: acc.partial + f.partial,
      out_of_scope: acc.out_of_scope + f.out_of_scope,
      total: acc.total + f.total,
    }),
    { covered: 0, partial: 0, out_of_scope: 0, total: 0 },
  );
  const priorities = coverages.flatMap(prioritiesOf);
  return { frameworks, overall, priorities };
}
