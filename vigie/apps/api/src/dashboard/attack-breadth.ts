/**
 * LARGEUR D'ATTAQUE (pur, aucune E/S). Complément de la persistance (attack-persistence),
 * qui mesure la DURÉE : ici on mesure la LARGEUR — combien de techniques ATT&CK parentes
 * DISTINCTES visent une même entité (IP source, extraite de la référence
 * `SENTINEL-<technique>-<ip>`). Une entité frappée par plusieurs techniques distinctes est
 * une campagne MULTI-TECHNIQUES contre cette cible, au-delà d'un signal isolé.
 *
 * Déterministe : même entrée, même sortie. Une technique répétée ne compte qu'une fois ;
 * une détection sans entité ou sans technique est ignorée (jamais d'invention, CLAUDE.md §4).
 * C'est l'analogue plateforme de kill_chain_progression du moteur Scale.
 */
const MS_PER_DAY = 86_400_000;
const SUBTECH_SEP = '.';
const PARENT = 0;
const NONE = 0;
const MIN_STAGES_DEFAULT = 3;

export interface BreadthDetection {
  readonly mitre: string | null;
  readonly sourceIp: string | null;
  readonly aware_at: string | null;
}

export interface MultiStageCampaign {
  readonly entity: string;
  readonly techniques: readonly string[];
  readonly stageCount: number;
  readonly count: number;
  readonly multiStage: boolean;
  readonly first_seen: string | null;
  readonly last_seen: string | null;
  readonly span_days: number | null;
}

export interface AttackBreadth {
  readonly count: number;
  readonly campaigns: readonly MultiStageCampaign[];
}

interface Acc {
  readonly techniques: Set<string>;
  first: number | null;
  last: number | null;
  count: number;
}

function parentTechnique(mitre: string | null): string | null {
  if (mitre === null) return null;
  const parent = mitre.split(SUBTECH_SEP)[PARENT];
  return parent === '' ? null : parent;
}

function awareMs(awareAt: string | null): number | null {
  if (awareAt === null) return null;
  const parsed = Date.parse(awareAt);
  return Number.isNaN(parsed) ? null : parsed;
}

function iso(ms: number | null): string | null {
  return ms === null ? null : new Date(ms).toISOString();
}

function spanDays(first: number | null, last: number | null): number | null {
  return first === null || last === null ? null : Math.floor((last - first) / MS_PER_DAY);
}

function toCampaign(entity: string, acc: Acc, minStages: number): MultiStageCampaign {
  const techniques = Array.from(acc.techniques).sort();
  return {
    entity,
    techniques,
    stageCount: techniques.length,
    count: acc.count,
    multiStage: techniques.length >= minStages,
    first_seen: iso(acc.first),
    last_seen: iso(acc.last),
    span_days: spanDays(acc.first, acc.last),
  };
}

/**
 * Agrège les détections par entité (IP source) et renvoie les campagnes multi-techniques
 * (au moins `minStages` techniques distinctes), triées par nombre d'étapes décroissant puis
 * activité la plus récente. Seules les campagnes multi-techniques sont retournées.
 */
export function summarizeAttackBreadth(
  detections: readonly BreadthDetection[],
  minStages: number = MIN_STAGES_DEFAULT,
): AttackBreadth {
  const byEntity = detections.reduce<Map<string, Acc>>((acc, d) => {
    const tech = parentTechnique(d.mitre);
    if (tech === null || d.sourceIp === null) return acc;
    const cur = acc.get(d.sourceIp);
    const ms = awareMs(d.aware_at);
    if (cur === undefined) {
      acc.set(d.sourceIp, { techniques: new Set([tech]), first: ms, last: ms, count: 1 });
      return acc;
    }
    cur.techniques.add(tech);
    cur.count += 1;
    if (ms !== null) {
      cur.first = cur.first === null ? ms : Math.min(cur.first, ms);
      cur.last = cur.last === null ? ms : Math.max(cur.last, ms);
    }
    return acc;
  }, new Map<string, Acc>());

  const campaigns = Array.from(byEntity.entries())
    .map(([entity, acc]) => toCampaign(entity, acc, minStages))
    .filter((c) => c.multiStage)
    .sort((a, b) => b.stageCount - a.stageCount || Date.parse(b.last_seen ?? '') - Date.parse(a.last_seen ?? ''));

  return { count: campaigns.length, campaigns };
}

export const BREADTH_MIN_STAGES = MIN_STAGES_DEFAULT;
export const BREADTH_NONE = NONE;
