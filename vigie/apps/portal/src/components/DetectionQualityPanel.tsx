import type { ReactElement } from 'react';
import { detectionQualityView, type TechniqueRef } from '@/lib/detection-quality';

const NONE = 0;
const SAMPLE_MAX = 8;

function refs(list: readonly TechniqueRef[]): string {
  return list.slice(NONE, SAMPLE_MAX).map((t) => t.technique).join(' · ');
}

/**
 * Tuile « Détection actionnable (plateforme) » — la face portail de `sentinel-soc quality`,
 * lue depuis le catalogue EXPORTE (detection-quality.json, source unique, garde CI). Part des
 * détections complètes (source de données ET playbook de réponse). Niveau plateforme,
 * indépendant du tenant — jamais une pénalité factice. Les détections incomplètes sont
 * NOMMÉES, pas masquées (CLAUDE.md §4). Même source déterministe que la console.
 */
export function DetectionQualityPanel(): ReactElement {
  const q = detectionQualityView();
  const gaps = q.detectionOnly > NONE || q.sourceless > NONE;
  return (
    <section className="quality-panel" aria-label="Détection actionnable de la plateforme">
      <h2>Détection actionnable — {q.completenessPct}%</h2>
      <ul className="quality-stats">
        <li>
          <span className="quality-val">{q.complete}/{q.techniquesTotal}</span>
          <span className="quality-lbl">complètes (source + réponse)</span>
        </li>
        <li className={q.detectionOnly > NONE ? 'is-gap' : undefined}>
          <span className="quality-val">{q.detectionOnly}</span>
          <span className="quality-lbl">détection sans réponse</span>
        </li>
        <li className={q.sourceless > NONE ? 'is-gap' : undefined}>
          <span className="quality-val">{q.sourceless}</span>
          <span className="quality-lbl">sans source de données</span>
        </li>
      </ul>
      {gaps ? (
        <p className="quality-gaps">
          À outiller : {refs(q.detectionOnlyTechniques)}{q.sourceless > NONE ? ` · sans source : ${refs(q.sourcelessTechniques)}` : ''}
        </p>
      ) : (
        <p className="quality-ok">Catalogue 100% actionnable : chaque détection a une source et un playbook de réponse.</p>
      )}
    </section>
  );
}
