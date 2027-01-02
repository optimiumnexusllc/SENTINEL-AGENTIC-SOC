import type { ReactElement } from 'react';
import { maturityIndexView, type MaturityAxis } from '@/lib/maturity-index';

const FULL = 100;

function AxisRow({ axis }: { axis: MaturityAxis }): ReactElement {
  return (
    <li className="maturity-axis">
      <span className="maturity-axis-label">{axis.label} <span className="maturity-axis-weight">×{axis.weight}</span></span>
      <span className="maturity-bar" aria-hidden="true">
        <span className="maturity-bar-fill" style={{ width: `${axis.pct}%` }} />
      </span>
      <span className="maturity-axis-pct">{axis.pct}%</span>
    </li>
  );
}

/**
 * Tuile « Indice de maturité SOC (plateforme) » — la face portail de `sentinel-soc maturity` :
 * un chiffre directeur (0–100 + lettre) lu depuis le catalogue EXPORTE (maturity-index.json,
 * source unique, garde CI), avec le DÉTAIL par axe pondéré (explicable, pas une boîte noire).
 * Niveau plateforme, indépendant du tenant — jamais une pénalité factice. Le sens passe par
 * le texte (score, lettre, % par axe), pas seulement la barre (WCAG).
 */
export function MaturityIndexPanel(): ReactElement {
  const m = maturityIndexView();
  return (
    <section className="maturity-index-panel" aria-label="Indice de maturité de détection de la plateforme">
      <h2>Indice de maturité SOC — {m.score}/{FULL} (note {m.grade})</h2>
      <ul className="maturity-axes">
        {m.axes.map((axis) => (
          <AxisRow key={axis.key} axis={axis} />
        ))}
      </ul>
    </section>
  );
}
