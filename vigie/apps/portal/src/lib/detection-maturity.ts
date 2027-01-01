// MATURITE DE DETECTION de la plateforme (niveau produit, independant du tenant) : la face
// portail de `sentinel-soc coverage`. Lit attack-capability.json, EXPORTE du catalogue
// SENTINEL (source unique, garde anti-derive CI). Honnete : montre les angles morts et la
// priorite de renforcement, ne les masque pas. Ce n'est PAS une donnee tenant, donc jamais
// une penalite de note : c'est la capacite de detection de la plateforme, telle quelle.

import attackCapability from './attack-capability.json';

const NONE = 0;

interface CapabilityTactic {
  id: string;
  label: string;
  techniques: number;
  with_playbook: number;
}

export interface TacticRef {
  id: string;
  label: string;
}

export interface DetectionMaturity {
  techniquesTotal: number;
  tacticsCovered: number;
  tacticsTotal: number;
  techniquesWithPlaybook: number;
  detectionOnly: number;
  blind: TacticRef[];
  leastDetectable: { id: string; label: string; techniques: number } | null;
}

const BY_TACTIC = attackCapability.by_tactic as readonly CapabilityTactic[];
const SUMMARY = attackCapability.summary;

function labelOf(id: string): string {
  return BY_TACTIC.find((t) => t.id === id)?.label ?? id;
}

/** Instantané déterministe de la maturité de détection, depuis le catalogue exporté. */
export function detectionMaturity(): DetectionMaturity {
  const blind = (SUMMARY.blind_tactics as readonly string[]).map((id) => ({ id, label: labelOf(id) }));
  const candidates = BY_TACTIC.filter((t) => t.techniques > NONE);
  const leastDetectable = candidates.reduce<DetectionMaturity['leastDetectable']>(
    (min, t) =>
      min === null || t.techniques < min.techniques ? { id: t.id, label: t.label, techniques: t.techniques } : min,
    null,
  );
  return {
    techniquesTotal: SUMMARY.techniques_total,
    tacticsCovered: SUMMARY.tactics_covered,
    tacticsTotal: SUMMARY.tactics_total,
    techniquesWithPlaybook: SUMMARY.techniques_with_playbook,
    detectionOnly: SUMMARY.detection_only,
    blind,
    leastDetectable,
  };
}
