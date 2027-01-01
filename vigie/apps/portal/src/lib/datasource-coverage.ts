import datasourceCoverage from './datasource-coverage.json';

/**
 * Couverture par SOURCE DE DONNEES de la plateforme, lue depuis le catalogue EXPORTE
 * (datasource-coverage.json, source unique, garde anti-derive CI). Montre sur quelles
 * sources de log repose la detection et lesquelles sont des points de defaillance
 * UNIQUES de collecte (sole_source) -- le pendant << collecte >> de la capacite de
 * detection. Pur et deterministe ; rien n'est reinvente ici.
 */

export interface DataSourceRow {
  readonly source: string;
  readonly techniques: number;
  readonly soleSource: number;
}

export interface CriticalSource {
  readonly source: string;
  readonly techniques: number;
  readonly soleSource: number;
}

export interface DataSourceCoverage {
  readonly sourcesTotal: number;
  readonly techniquesTotal: number;
  readonly spofSources: readonly string[];
  readonly mostCritical: CriticalSource | null;
  readonly bySource: readonly DataSourceRow[];
}

interface RawRow {
  readonly source: string;
  readonly techniques: number;
  readonly sole_source: number;
}

interface RawCritical {
  readonly source: string;
  readonly techniques: number;
  readonly sole_source: number;
}

function toCritical(raw: RawCritical | null): CriticalSource | null {
  return raw === null
    ? null
    : { source: raw.source, techniques: raw.techniques, soleSource: raw.sole_source };
}

export function dataSourceCoverage(): DataSourceCoverage {
  const summary = datasourceCoverage.summary;
  const bySource = datasourceCoverage.by_source.map((r: RawRow) => ({
    source: r.source,
    techniques: r.techniques,
    soleSource: r.sole_source,
  }));
  return {
    sourcesTotal: summary.sources_total,
    techniquesTotal: summary.techniques_total,
    spofSources: summary.spof_sources,
    mostCritical: toCritical(summary.most_critical as RawCritical | null),
    bySource,
  };
}
