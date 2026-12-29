/**
 * SCELLEMENT d'un instantané de rapport : condensat SHA-256 d'une sérialisation
 * CANONIQUE (clés triées récursivement) du rapport. Deux buts :
 *  - stabilité : jsonb en PostgreSQL ne garantit pas l'ordre des clés ; canonicaliser
 *    avant de hacher rend le condensat identique à l'écriture et à la relecture ;
 *  - inviolabilité : toute altération du rapport archivé en base change le condensat
 *    recalculé, donc l'endpoint de vérification la détecte.
 * Pur : aucune E/S hormis le hachage.
 */
import { createHash } from 'node:crypto';

/** Sérialisation déterministe : objets avec clés triées, tableaux préservés. */
export function canonicalize(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value) ?? 'null';
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(',')}]`;
  const entries = Object.keys(value as Record<string, unknown>)
    .sort()
    .map((k) => `${JSON.stringify(k)}:${canonicalize((value as Record<string, unknown>)[k])}`);
  return `{${entries.join(',')}}`;
}

/** Condensat SHA-256 (hex) de la forme canonique. Préfixé pour expliciter l'algo. */
export function sealDigest(report: unknown): string {
  return `sha256:${createHash('sha256').update(canonicalize(report)).digest('hex')}`;
}
