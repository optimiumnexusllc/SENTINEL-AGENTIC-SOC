import type { ReactElement } from 'react';
import { detectionMaturity } from '@/lib/detection-maturity';

const NONE = 0;

/**
 * Maturité de détection de la PLATEFORME (capacité produit, indépendante du tenant) — la face
 * portail de `sentinel-soc coverage`. Montre, depuis le catalogue exporté : tactiques
 * couvertes, techniques avec playbook, détections sans réponse, tactiques aveugles et la
 * priorité de renforcement. Sens porté par le texte (WCAG). Ce n'est pas une note de tenant :
 * c'est l'état de la capacité de détection, angles morts compris (honnêteté).
 */
export function DetectionMaturityPanel(): ReactElement {
  const m = detectionMaturity();
  return (
    <section className="maturity-panel" aria-label="Maturité de détection de la plateforme">
      <h2>Maturité de détection (plateforme)</h2>
      <ul className="maturity-stats">
        <li>
          <span className="maturity-val">{m.tacticsCovered}/{m.tacticsTotal}</span>
          <span className="maturity-lbl">tactiques couvertes</span>
        </li>
        <li>
          <span className="maturity-val">{m.techniquesTotal}</span>
          <span className="maturity-lbl">techniques au catalogue</span>
        </li>
        <li>
          <span className="maturity-val">{m.techniquesWithPlaybook}</span>
          <span className="maturity-lbl">avec playbook</span>
        </li>
        <li className={m.detectionOnly > NONE ? 'is-gap' : ''}>
          <span className="maturity-val">{m.detectionOnly}</span>
          <span className="maturity-lbl">détection sans réponse</span>
        </li>
      </ul>
      {m.leastDetectable !== null && (
        <p className="maturity-priority">
          Priorité : renforcer « {m.leastDetectable.label} » ({m.leastDetectable.techniques} technique(s) détectable(s)).
        </p>
      )}
      {m.blind.length > NONE && (
        <p className="maturity-blind">
          Tactiques aveugles : {m.blind.map((b) => b.label).join(', ')} (hors capacité actuelle, montré sans le masquer).
        </p>
      )}
    </section>
  );
}
