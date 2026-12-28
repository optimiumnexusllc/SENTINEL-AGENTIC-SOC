/**
 * BACKOFF de livraison webhook. Pur, déterministe. Après un échec, la prochaine
 * tentative est repoussée d'un délai croissant (exponentiel, borné), de sorte
 * qu'un endpoint en panne ne soit pas martelé à chaque cycle de dispatch.
 */
const BASE_DELAY_SECONDS = 60; // 1 min après le 1er échec
const FACTOR = 5; // x5 à chaque échec : 60, 300, 1500, 7500…
const MAX_DELAY_SECONDS = 21600; // plafond : 6 h
const MS_PER_SECOND = 1000;

/**
 * Délai (secondes) avant la prochaine tentative après `attempts` échecs cumulés.
 * attempts=1 -> 60 s ; 2 -> 300 s ; 3 -> 1500 s ; … plafonné à 6 h. attempts<=0 -> 0.
 */
export function nextAttemptDelaySeconds(attempts: number): number {
  if (attempts <= 0) return 0;
  const raw = BASE_DELAY_SECONDS * FACTOR ** (attempts - 1);
  return Math.min(MAX_DELAY_SECONDS, raw);
}

/** Horodatage ISO de la prochaine tentative après `attempts` échecs, depuis nowMs. */
export function nextAttemptAt(attempts: number, nowMs: number): string {
  return new Date(nowMs + nextAttemptDelaySeconds(attempts) * MS_PER_SECOND).toISOString();
}

/**
 * Une notification est DUE (réessayable) si elle n'a pas de prochaine tentative
 * programmée (jamais tentée) ou si cette échéance est passée.
 */
export function isDue(nextAttemptIso: string | null, nowMs: number): boolean {
  if (nextAttemptIso === null) return true;
  const at = Date.parse(nextAttemptIso);
  if (Number.isNaN(at)) return true;
  return at <= nowMs;
}
