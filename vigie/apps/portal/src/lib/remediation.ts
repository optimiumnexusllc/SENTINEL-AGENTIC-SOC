import remediation from './remediation.json';

/**
 * Plan de remédiation de posture de la plateforme, lu depuis le catalogue EXPORTÉ
 * (remediation.json, source unique, garde anti-dérive CI) — la face portail de
 * `sentinel-soc remediate`. Niveau plateforme, indépendant du tenant. Chaque action relie une
 * lacune réelle à l'axe de maturité qu'elle lèverait ; le gain de note n'est chiffré que pour
 * la largeur et la profondeur (effet direct et borné), qualitatif pour la résilience.
 */

export type RemediationPriority = 'high' | 'medium' | 'low';

export interface RemediationItem {
  readonly priority: RemediationPriority;
  readonly kind: string;
  readonly axis: string;
  readonly action: string;
  readonly rationale: string;
  readonly scoreGain: number | null;
}

export interface RemediationPlan {
  readonly currentScore: number;
  readonly grade: string;
  readonly quantifiedGain: number;
  readonly potentialScore: number;
  readonly items: readonly RemediationItem[];
}

interface RawItem {
  readonly priority: string;
  readonly kind: string;
  readonly axis: string;
  readonly action: string;
  readonly rationale: string;
  readonly score_gain: number | null;
}

function itemView(raw: RawItem): RemediationItem {
  return {
    priority: raw.priority as RemediationPriority,
    kind: raw.kind,
    axis: raw.axis,
    action: raw.action,
    rationale: raw.rationale,
    scoreGain: raw.score_gain,
  };
}

export function remediationView(): RemediationPlan {
  return {
    currentScore: remediation.current_score,
    grade: remediation.grade,
    quantifiedGain: remediation.quantified_gain,
    potentialScore: remediation.potential_score,
    items: (remediation.plan as readonly RawItem[]).map(itemView),
  };
}
