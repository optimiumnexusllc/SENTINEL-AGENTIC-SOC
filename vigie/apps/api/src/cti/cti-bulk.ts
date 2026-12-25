import type { CtiInput } from './cti.service';

/**
 * Validation + normalisation d'un lot de signaux CTI (rafraîchissement de flux).
 * Pur (aucune E/S), déterministe : si un seul élément est invalide, TOUT le lot
 * est rejeté avec un message précis — jamais d'application partielle silencieuse
 * (CLAUDE.md §4/§5). L'appelant n'écrit qu'un lot entièrement valide.
 */
export const CTI_BATCH_MAX = 1000;
const CVE_MAX_LEN = 64;
const EPSS_MIN = 0;
const EPSS_MAX = 1;

export type CtiBatchResult =
  | { readonly ok: true; readonly signals: readonly CtiInput[] }
  | { readonly ok: false; readonly error: string };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function validEpss(v: unknown): boolean {
  if (v === undefined || v === null) return true;
  return typeof v === 'number' && Number.isFinite(v) && v >= EPSS_MIN && v <= EPSS_MAX;
}

function validateOne(raw: unknown, index: number): string | null {
  if (!isRecord(raw)) return `élément ${index} : objet attendu`;
  const cve = raw.cve;
  if (typeof cve !== 'string' || cve.trim().length === 0) return `élément ${index} : champ 'cve' requis`;
  if (cve.length > CVE_MAX_LEN) return `élément ${index} : 'cve' trop long (max ${CVE_MAX_LEN})`;
  if (!validEpss(raw.epss)) return `élément ${index} : 'epss' doit être un nombre dans [${EPSS_MIN}, ${EPSS_MAX}] ou nul`;
  return null;
}

function normalizeOne(raw: Record<string, unknown>): CtiInput {
  return {
    cve: (raw.cve as string).trim(),
    kev: raw.kev === true,
    exploited: raw.exploited === true,
    epss: typeof raw.epss === 'number' ? raw.epss : null,
  };
}

/** Valide et normalise le corps `{ signals: [...] }`. */
export function parseCtiBatch(body: unknown): CtiBatchResult {
  if (!isRecord(body) || !Array.isArray(body.signals)) {
    return { ok: false, error: "champ 'signals' (tableau) requis" };
  }
  const raw = body.signals;
  if (raw.length === 0) return { ok: false, error: 'lot vide' };
  if (raw.length > CTI_BATCH_MAX) return { ok: false, error: `lot trop grand (max ${CTI_BATCH_MAX})` };

  const firstError = raw.map((s, i) => validateOne(s, i)).find((e) => e !== null);
  if (firstError != null) return { ok: false, error: firstError };

  const signals = raw.map((s) => normalizeOne(s as Record<string, unknown>));
  const cves = signals.map((s) => s.cve);
  if (new Set(cves).size !== cves.length) {
    return { ok: false, error: 'CVE en double dans le lot (chaque CVE doit être unique)' };
  }
  return { ok: true, signals };
}
