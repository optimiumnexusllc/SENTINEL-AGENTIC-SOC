import type { ReactElement } from 'react';
import type { Nis2MeasuresCoverage, MeasureStatus, Nis2Measure } from '@/lib/types';

const STATUS_LABEL: Record<MeasureStatus, string> = {
  covered: 'Couvert',
  partial: 'Partiel',
  out_of_scope: 'Hors périmètre',
};

function statusClass(status: MeasureStatus): string {
  if (status === 'covered') return 'nis2-measure is-covered';
  if (status === 'partial') return 'nis2-measure is-partial';
  return 'nis2-measure is-out';
}

function pointLabel(measure: Nis2Measure): string {
  return `21(2)(${measure.point})`;
}

/**
 * Couverture des mesures de gestion des risques NIS2 (art. 21.2) par les contrôles de la
 * plateforme. Chaque mesure porte son statut EN TEXTE (Couvert / Partiel / Hors périmètre),
 * jamais la couleur seule (WCAG), la liste des contrôles concrets et, pour les mesures
 * partielles ou hors périmètre, une note d'honnêteté (ce qui reste organisationnel). C'est une
 * traçabilité technique, ni une certification ni un avis juridique.
 */
export function Nis2MeasuresPanel({ coverage }: { coverage: Nis2MeasuresCoverage }): ReactElement {
  const { summary } = coverage;
  return (
    <section className="nis2-panel" aria-label="Couverture des mesures NIS2 (art. 21.2)">
      <h2>
        Mesures NIS2 (art. 21.2) — {summary.covered} couvert(s), {summary.partial} partiel(s),{' '}
        {summary.out_of_scope} hors périmètre, sur {summary.total}
      </h2>
      <p className="nis2-source">
        Source : <a href={coverage.url} rel="noreferrer" target="_blank">EUR‑Lex, {coverage.framework} {coverage.article}</a>.
        Traçabilité technique — ni certification ni avis juridique.
      </p>
      <ol className="nis2-list">
        {coverage.measures.map((m) => (
          <li key={m.point} className={statusClass(m.status)}>
            <div className="nis2-head">
              <span className="nis2-point">{pointLabel(m)}</span>
              <span className="nis2-title">{m.title}</span>
              <span className="nis2-status">{STATUS_LABEL[m.status]}</span>
            </div>
            {m.controls.length > 0 && (
              <ul className="nis2-controls">
                {m.controls.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>
            )}
            {m.note !== undefined && <p className="nis2-note">{m.note}</p>}
          </li>
        ))}
      </ol>
    </section>
  );
}
