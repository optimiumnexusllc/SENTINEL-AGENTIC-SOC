import detectionQuality from './detection-quality.json';

/**
 * Complétude de détection de la plateforme, lue depuis le catalogue EXPORTE
 * (detection-quality.json, source unique, garde anti-dérive CI). Part des détections
 * ACTIONNABLES de bout en bout (source de données ET playbook de réponse) — le pendant
 * « réponse » de la maturité et des sources de collecte. Pur et déterministe.
 */

const PCT = 100;

export interface TechniqueRef {
  readonly technique: string;
  readonly name: string;
  readonly tactic: string;
}

export interface DetectionQuality {
  readonly techniquesTotal: number;
  readonly complete: number;
  readonly detectionOnly: number;
  readonly sourceless: number;
  readonly completenessPct: number;
  readonly detectionOnlyTechniques: readonly TechniqueRef[];
  readonly sourcelessTechniques: readonly TechniqueRef[];
}

export function detectionQualityView(): DetectionQuality {
  return {
    techniquesTotal: detectionQuality.techniques_total,
    complete: detectionQuality.complete,
    detectionOnly: detectionQuality.detection_only,
    sourceless: detectionQuality.sourceless,
    completenessPct: Math.round(detectionQuality.completeness_ratio * PCT),
    detectionOnlyTechniques: detectionQuality.detection_only_techniques,
    sourcelessTechniques: detectionQuality.sourceless_techniques,
  };
}
