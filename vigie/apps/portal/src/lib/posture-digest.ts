import digest from './posture-digest.json';

/**
 * Synthèse de posture de détection de la plateforme, lue depuis le catalogue EXPORTÉ
 * (posture-digest.json, source unique, garde anti-dérive CI) — la face portail de
 * `sentinel-soc digest`. Niveau plateforme, indépendant du tenant. L'angle validation BAS
 * (runtime opérateur) est volontairement absent de l'artefact : le portail montre les angles
 * de build (couverture, sources, qualité, maturité) et les risques dérivés des faits.
 */

const PCT = 100;
const ZERO = 0;

export type RiskSeverity = 'high' | 'medium';

export interface HeadlineRisk {
  readonly kind: string;
  readonly severity: RiskSeverity;
  readonly text: string;
}

export interface PostureDigest {
  readonly techniquesTotal: number;
  readonly tacticsCovered: number;
  readonly tacticsTotal: number;
  readonly blindTactics: readonly string[];
  readonly completenessPct: number;
  readonly detectionOnly: number;
  readonly sourcesTotal: number;
  readonly spofCount: number;
  readonly criticalSource: string | null;
  readonly criticalSoleSource: number;
  readonly maturityScore: number;
  readonly maturityGrade: string;
  readonly risks: readonly HeadlineRisk[];
}

export function postureDigestView(): PostureDigest {
  const crit = digest.data_sources.most_critical;
  return {
    techniquesTotal: digest.techniques_total,
    tacticsCovered: digest.tactics.covered,
    tacticsTotal: digest.tactics.total,
    blindTactics: digest.tactics.blind,
    completenessPct: Math.round(digest.completeness_ratio * PCT),
    detectionOnly: digest.detection_only,
    sourcesTotal: digest.data_sources.total,
    spofCount: digest.data_sources.spof_count,
    criticalSource: crit ? crit.source : null,
    criticalSoleSource: crit ? crit.sole_source : ZERO,
    maturityScore: digest.maturity.score,
    maturityGrade: digest.maturity.grade,
    risks: digest.headline_risks as readonly HeadlineRisk[],
  };
}
