import type { DetectionItem } from './types';
import attackMap from './attack-map.json';
import attackCapability from './attack-capability.json';

/**
 * Couverture ATT&CK d'un tenant : à partir des détections corrélées (chacune portant une
 * technique), on projette sur les TACTIQUES de la chaîne d'attaque (ordre kill-chain) pour
 * montrer jusqu'où l'adversaire a progressé. Pur, déterministe ; la carte technique→tactique
 * est GÉNÉRÉE depuis le catalogue (source unique), jamais réinventée ici.
 */

interface TacticDef {
  id: string;
  label: string;
}

const TACTICS: readonly TacticDef[] = attackMap.tactics;
const TECHNIQUE_TACTIC: Record<string, string> = attackMap.techniques;
const SUBTECH_SEP = '.';
const PARENT = 0;
const NONE = 0;

// Capacité de détection par tactique (combien de techniques la plateforme SAIT détecter),
// depuis attack-capability.json — source unique générée du catalogue (content). Sert à
// situer l'observé du tenant sur le détectable : « 2 vues sur 8 détectables ».
interface CapabilityTactic {
  id: string;
  techniques: number;
}
const DETECTABLE: Record<string, number> = Object.fromEntries(
  (attackCapability.by_tactic as readonly CapabilityTactic[]).map((c) => [c.id, c.techniques]),
);

function tacticOf(mitre: string): string | null {
  const direct = TECHNIQUE_TACTIC[mitre];
  if (direct !== undefined) return direct;
  // Une sous-technique inconnue hérite de la tactique de sa technique parente.
  const parent = mitre.split(SUBTECH_SEP)[PARENT];
  if (parent === undefined) return null;
  return TECHNIQUE_TACTIC[parent] ?? null;
}

export interface TacticCoverage {
  id: string;
  label: string;
  count: number;
  techniques: string[];
  detectable: number;
  active: boolean;
}

export interface TacticRef {
  id: string;
  label: string;
  detectable: number;
}

// Priorité de detection-engineering (capacité de la plateforme, indépendante du tenant) :
// où investir pour mieux voir. `leastDetectable` = la tactique NON aveugle qui compte le
// moins de techniques détectables (la plus fine à renforcer) ; `blindTactics` = celles
// qu'aucune règle ne couvre (detectable 0). Honnête : on montre les angles morts.
export interface DetectionPriority {
  leastDetectable: TacticRef | null;
  blindTactics: TacticRef[];
}

export interface AttackCoverage {
  tactics: TacticCoverage[];
  activeCount: number;
  totalCount: number;
  priority: DetectionPriority;
}

function detectionPriority(tactics: readonly TacticCoverage[]): DetectionPriority {
  const ref = (t: TacticCoverage): TacticRef => ({ id: t.id, label: t.label, detectable: t.detectable });
  const blindTactics = tactics.filter((t) => t.detectable === NONE).map(ref);
  const candidates = tactics.filter((t) => t.detectable > NONE);
  const leastDetectable = candidates.reduce<TacticRef | null>(
    (min, t) => (min === null || t.detectable < min.detectable ? ref(t) : min),
    null,
  );
  return { leastDetectable, blindTactics };
}

/**
 * Projette les détections sur les tactiques ATT&CK, dans l'ordre kill-chain. Chaque
 * tactique porte le nombre de détections et les techniques distinctes observées. Une
 * détection sans technique (ou de technique inconnue) n'est comptée dans aucune tactique
 * (aucune invention). L'ordre des tactiques vient de la carte générée.
 */
export function buildAttackCoverage(detections: readonly DetectionItem[]): AttackCoverage {
  const byTactic = new Map<string, Set<string>>();
  const counts = new Map<string, number>();
  detections.forEach((d) => {
    if (d.mitre === null) return;
    const tactic = tacticOf(d.mitre);
    if (tactic === null) return;
    const techs = byTactic.get(tactic) ?? new Set<string>();
    techs.add(d.mitre);
    byTactic.set(tactic, techs);
    counts.set(tactic, (counts.get(tactic) ?? NONE) + 1);
  });

  const tactics: TacticCoverage[] = TACTICS.map((t) => {
    const count = counts.get(t.id) ?? NONE;
    return {
      id: t.id,
      label: t.label,
      count,
      techniques: [...(byTactic.get(t.id) ?? new Set<string>())].sort(),
      detectable: DETECTABLE[t.id] ?? NONE,
      active: count > NONE,
    };
  });

  const activeCount = tactics.filter((t) => t.active).length;
  const totalCount = detections.filter((d) => d.mitre !== null && tacticOf(d.mitre) !== null).length;
  return { tactics, activeCount, totalCount, priority: detectionPriority(tactics) };
}
