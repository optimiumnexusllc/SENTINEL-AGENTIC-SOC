import type { ReactElement } from 'react';
import type { FrameworksSummary, FrameworkSummaryRow } from '@/lib/types';

const FULL_PCT = 100;

function barClass(pct: number): string {
  if (pct >= FULL_PCT) return 'fw-bar is-full';
  return 'fw-bar';
}

function frameworkLine(f: FrameworkSummaryRow): string {
  return `${f.covered} couvert(s), ${f.partial} partiel(s), ${f.out_of_scope} hors périmètre sur ${f.total}`;
}

/**
 * Synthèse multi-cadres de conformité (NIS2 + DORA) : une vue d'ensemble avant le détail.
 * Par cadre, le taux de couverture (couverts/total) en texte ET en barre (le texte porte le
 * sens, la barre n'est qu'un renfort — WCAG). Sous la synthèse, les mesures PARTIELLES à
 * combler en priorité (les gains les plus proches). Traçabilité technique, ni certification
 * ni avis juridique.
 */
export function FrameworksSummaryPanel({ summary }: { summary: FrameworksSummary }): ReactElement {
  const { overall } = summary;
  return (
    <section className="fw-summary" aria-label="Synthèse multi-cadres de conformité">
      <h2>
        Couverture réglementaire — {overall.covered} couvert(s), {overall.partial} partiel(s),{' '}
        {overall.out_of_scope} hors périmètre, sur {overall.total} mesures ({summary.frameworks.length} cadres)
      </h2>
      <ul className="fw-rows">
        {summary.frameworks.map((f) => (
          <li key={f.framework} className="fw-row">
            <a className="fw-name" href={f.url} rel="noreferrer" target="_blank">
              {f.framework} <span className="fw-article">{f.article}</span>
            </a>
            <span className="fw-pct">{f.coverage_pct}% couvert</span>
            <span className={barClass(f.coverage_pct)} aria-hidden="true">
              <span className="fw-bar-fill" style={{ width: `${f.coverage_pct}%` }} />
            </span>
            <span className="fw-detail">{frameworkLine(f)}</span>
          </li>
        ))}
      </ul>
      {summary.priorities.length > 0 && (
        <div className="fw-priorities">
          <h3>Feuille de route — mesures partielles à combler</h3>
          <ul>
            {summary.priorities.map((p) => (
              <li key={`${p.framework}-${p.ref}`}>
                <span className="fw-prio-ref">{p.framework} {p.ref}</span> — {p.title}
                {p.path !== undefined && <span className="fw-prio-path"> → {p.path}</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
