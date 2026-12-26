/**
 * Lecture de la piste d'audit (audit_log) : bornes de pagination. Pur et
 * déterministe. La table est append-only et tenant-scopée (RLS) ; ce module ne
 * fait que normaliser la taille de page demandée.
 */
export const AUDIT_DEFAULT_LIMIT = 50;
export const AUDIT_MAX_LIMIT = 200;
const AUDIT_MIN_LIMIT = 1;
const DECIMAL = 10;

/**
 * Normalise la limite demandée : entier dans [1, 200], défaut 50 si absente ou
 * invalide. Jamais d'erreur (une limite farfelue est ramenée aux bornes).
 */
export function parseAuditLimit(raw: string | undefined): number {
  if (raw === undefined) return AUDIT_DEFAULT_LIMIT;
  const n = Number.parseInt(raw, DECIMAL);
  if (Number.isNaN(n)) return AUDIT_DEFAULT_LIMIT;
  return Math.min(AUDIT_MAX_LIMIT, Math.max(AUDIT_MIN_LIMIT, n));
}
