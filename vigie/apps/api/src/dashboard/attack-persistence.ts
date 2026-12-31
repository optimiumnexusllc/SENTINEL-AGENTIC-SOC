/**
 * PERSISTANCE D'ATTAQUE (pur, aucune E/S). À partir des détections SENTINEL d'un tenant
 * (incidents de référence `SENTINEL-<technique>-<ip>`, cf. detections.ts), repère les
 * chaînes d'attaque ENCORE ACTIVES dans la durée — une campagne soutenue, pas un pic isolé.
 *
 * Une technique parente ATT&CK est jugée « persistante » quand ses détections, sur ce
 * tenant, cumulent les trois conditions DÉTERMINISTES :
 *   1. au moins deux signaux (sinon aucune durée mesurable),
 *   2. un écart première→dernière détection ≥ 24 h (durée réelle de la campagne),
 *   3. une dernière détection récente (< 7 jours) — la campagne est encore active.
 * Une détection sans horodatage est ignorée (jamais d'invention de durée, CLAUDE.md §4).
 * L'IA propose, le contrôle déterministe tranche : c'est ce booléen qui pèsera sur la note.
 */
const MS_PER_DAY = 86_400_000;
const MIN_SPAN_DAYS = 1; // >= 24 h entre la première et la dernière détection
const RECENT_DAYS = 7; // dernière détection dans les 7 derniers jours (encore active)
const MIN_SIGNALS = 2; // au moins deux signaux pour qu'une durée existe
const MIN_SPAN_MS = MIN_SPAN_DAYS * MS_PER_DAY;
const RECENT_MS = RECENT_DAYS * MS_PER_DAY;
const SUBTECH_SEP = '.';
const PARENT = 0;
const NONE = 0;
const FIRST_SIGNAL = 1;

export interface PersistenceDetection {
  readonly mitre: string | null;
  readonly aware_at: string | null;
}

export interface PersistentChain {
  readonly technique: string;
  readonly first_seen: string;
  readonly last_seen: string;
  readonly span_days: number;
  readonly count: number;
}

export interface AttackPersistence {
  readonly count: number;
  readonly chains: readonly PersistentChain[];
}

interface Span {
  readonly first: number;
  readonly last: number;
  readonly count: number;
}

// Technique parente (sans la sous-technique) ; null si absente.
function parentTechnique(mitre: string | null): string | null {
  if (mitre === null) return null;
  const parent = mitre.split(SUBTECH_SEP)[PARENT];
  return parent === '' ? null : parent;
}

// Millisecondes epoch de l'horodatage, ou null s'il manque ou est illisible.
function awareMs(awareAt: string | null): number | null {
  if (awareAt === null) return null;
  const parsed = Date.parse(awareAt);
  return Number.isNaN(parsed) ? null : parsed;
}

function fold(acc: Map<string, Span>, tech: string, ms: number): Map<string, Span> {
  const cur = acc.get(tech);
  const next: Span =
    cur === undefined
      ? { first: ms, last: ms, count: FIRST_SIGNAL }
      : { first: Math.min(cur.first, ms), last: Math.max(cur.last, ms), count: cur.count + FIRST_SIGNAL };
  acc.set(tech, next);
  return acc;
}

function isPersistent(span: Span, nowMs: number): boolean {
  const sustained = span.last - span.first >= MIN_SPAN_MS;
  const active = nowMs - span.last <= RECENT_MS;
  return span.count >= MIN_SIGNALS && sustained && active;
}

function toChain(technique: string, span: Span): PersistentChain {
  return {
    technique,
    first_seen: new Date(span.first).toISOString(),
    last_seen: new Date(span.last).toISOString(),
    span_days: Math.floor((span.last - span.first) / MS_PER_DAY),
    count: span.count,
  };
}

/**
 * Agrège les détections par technique parente et renvoie les chaînes persistantes (encore
 * actives au-delà du seuil de durée), triées de la plus récemment active à la plus ancienne.
 * `nowMs` est injecté pour le déterminisme. Aucune détection horodatée → aucune persistance.
 */
export function summarizeAttackPersistence(
  detections: readonly PersistenceDetection[],
  nowMs: number,
): AttackPersistence {
  const spans = detections.reduce<Map<string, Span>>((acc, d) => {
    const tech = parentTechnique(d.mitre);
    const ms = awareMs(d.aware_at);
    if (tech === null || ms === null) return acc;
    return fold(acc, tech, ms);
  }, new Map<string, Span>());

  const chains = Array.from(spans.entries())
    .filter(([, span]) => isPersistent(span, nowMs))
    .map(([technique, span]) => toChain(technique, span))
    .sort((a, b) => Date.parse(b.last_seen) - Date.parse(a.last_seen));

  return { count: chains.length, chains };
}

export const PERSISTENCE_MIN_SPAN_DAYS = MIN_SPAN_DAYS;
export const PERSISTENCE_RECENT_DAYS = RECENT_DAYS;
export const PERSISTENCE_NONE = NONE;
