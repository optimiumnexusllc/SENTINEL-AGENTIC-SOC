import type { ReactElement } from 'react';
import { dataSourceCoverage, type DataSourceRow } from '@/lib/datasource-coverage';

const NONE = 0;

function sourceLine(row: DataSourceRow): string {
  const sole = row.soleSource > NONE ? ` · seule source de ${row.soleSource}` : '';
  return `${row.techniques} technique(s)${sole}`;
}

/**
 * Tuile « Sources de collecte » — la face portail de `sentinel-soc datasources`, lue
 * depuis le catalogue EXPORTE (datasource-coverage.json, source unique, garde CI).
 * Montre sur quelles sources de log repose la détection et lesquelles sont des points
 * de défaillance UNIQUES de collecte (marqués « seule source » EN TOUTES LETTRES, jamais
 * la couleur seule — WCAG). Niveau plateforme, indépendant du tenant — jamais une pénalité
 * factice. Montre la fragilité, ne la masque pas. Même source déterministe que la console.
 */
export function DataSourceCoveragePanel(): ReactElement {
  const cov = dataSourceCoverage();
  const critical = cov.mostCritical;
  return (
    <section className="datasources-panel" aria-label="Sources de collecte de la plateforme">
      <h2>Sources de collecte — {cov.sourcesTotal}</h2>
      <p className="datasources-summary">
        {cov.techniquesTotal} techniques au catalogue · {cov.spofSources.length} source(s) à point de défaillance unique
      </p>
      <ul className="datasources-list">
        {cov.bySource.map((row) => (
          <li
            key={row.source}
            className={row.soleSource > NONE ? 'datasource is-spof' : 'datasource'}
            title={sourceLine(row)}
          >
            <span className="datasource-name">{row.source}</span>
            <span className="datasource-detail">{sourceLine(row)}</span>
          </li>
        ))}
      </ul>
      {critical && (
        <p className="datasources-critical">
          Source la plus critique : {critical.source} — seule source de {critical.soleSource} technique(s), sa perte les rend aveugles.
        </p>
      )}
    </section>
  );
}
