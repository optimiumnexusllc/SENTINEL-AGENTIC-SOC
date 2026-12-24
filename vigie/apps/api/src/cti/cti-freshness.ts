/**
 * FRAÎCHEUR DU RENSEIGNEMENT (CTI). Le signal CTI (KEV / exploité / EPSS) pilote
 * le score de priorité (§7) : un signal périmé dégrade la décision. Ce module,
 * pur (aucune E/S), calcule l'âge et la péremption d'un signal pour les rendre
 * visibles — jamais pour modifier le score en silence (CLAUDE.md §4/§5).
 *
 * Seuil : 7 jours. EPSS est réévalué quotidiennement et le catalogue KEV
 * fréquemment ; au-delà d'une semaine, un signal mérite d'être rafraîchi.
 */
export const CTI_STALE_THRESHOLD_SECONDS = 604800;
const MS_PER_SECOND = 1000;
const AGE_FLOOR_SECONDS = 0;

export interface CtiFreshness {
  readonly as_of: string | null;
  readonly age_seconds: number | null;
  readonly stale: boolean;
}

/**
 * Calcule la fraîcheur d'un signal à partir de son horodatage de mise à jour.
 * Un signal absent (`updatedAt === null`) n'est pas « périmé » : il est absent
 * (stale=false, âge null) — l'appelant distingue présence et péremption.
 */
export function ctiFreshness(updatedAt: string | null, nowMs: number): CtiFreshness {
  if (updatedAt === null) return { as_of: null, age_seconds: null, stale: false };
  const then = Date.parse(updatedAt);
  if (Number.isNaN(then)) return { as_of: updatedAt, age_seconds: null, stale: false };
  const age = Math.max(AGE_FLOOR_SECONDS, Math.floor((nowMs - then) / MS_PER_SECOND));
  return { as_of: updatedAt, age_seconds: age, stale: age > CTI_STALE_THRESHOLD_SECONDS };
}

/** Vrai si le signal (présent) est périmé. Un signal absent n'est pas périmé. */
export function isCtiStale(updatedAt: string | null, nowMs: number): boolean {
  return ctiFreshness(updatedAt, nowMs).stale;
}
