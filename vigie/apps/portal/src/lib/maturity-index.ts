import maturityIndex from './maturity-index.json';

/**
 * Indice de maturité de détection de la plateforme, lu depuis le catalogue EXPORTE
 * (maturity-index.json, source unique, garde anti-dérive CI). Score 0–100 + lettre, agrégé
 * de trois axes pondérés (couverture, détection actionnable, résilience de collecte) — un
 * chiffre directeur explicable. Pur et déterministe.
 */

const PCT = 100;

export interface MaturityAxis {
  readonly key: string;
  readonly label: string;
  readonly pct: number;
  readonly weight: number;
}

export interface MaturityIndex {
  readonly score: number;
  readonly grade: string;
  readonly axes: readonly MaturityAxis[];
}

const AXIS_LABELS: Record<string, string> = {
  breadth: 'Couverture des tactiques',
  depth: 'Détection actionnable',
  resilience: 'Résilience de collecte',
};

const ZERO = 0;

function axisView(key: string): MaturityAxis {
  const axes = maturityIndex.axes as Record<string, number>;
  const weights = maturityIndex.weights as Record<string, number>;
  return { key, label: AXIS_LABELS[key] ?? key, pct: Math.round((axes[key] ?? ZERO) * PCT), weight: weights[key] ?? ZERO };
}

export function maturityIndexView(): MaturityIndex {
  return {
    score: maturityIndex.score,
    grade: maturityIndex.grade,
    axes: Object.keys(maturityIndex.axes).map(axisView),
  };
}
