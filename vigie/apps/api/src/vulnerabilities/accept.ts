/**
 * ACCEPTATION DE RISQUE (outillée). Accepter une vulnérabilité, c'est décider de
 * ne pas la corriger tout de suite — une décision à effet, donc contrôlée (§5) :
 * elle exige une justification ET une échéance bornée. À l'expiration, la
 * vulnérabilité ré-entre dans le SLA (voir sla.ts) : jamais d'exemption éternelle.
 *
 * Ce module est pur (aucune E/S) et déterministe : il valide/normalise l'entrée.
 */
import { SLA_DUE_SOON_SECONDS } from './sla';

export const ACCEPT_MAX_HORIZON_SECONDS = 31536000; // 365 j : horizon maximal d'une acceptation
const MS_PER_SECOND = 1000;
const REASON_MIN_LEN = 8;
const REASON_MAX_LEN = 500;

export type AcceptanceStatus = 'active' | 'expiring_soon' | 'expired';

/**
 * Statut d'une acceptation de risque d'après son échéance : expired (déjà passée,
 * la vuln a ré-entré le SLA), expiring_soon (dans la fenêtre d'alerte, à
 * renouveler ou corriger), active sinon. Fenêtre alignée sur le SLA (72 h).
 */
export function acceptanceStatus(acceptedUntil: string, nowMs: number): AcceptanceStatus {
  const until = Date.parse(acceptedUntil);
  if (Number.isNaN(until) || until < nowMs) return 'expired';
  if (until - nowMs <= SLA_DUE_SOON_SECONDS * MS_PER_SECOND) return 'expiring_soon';
  return 'active';
}

export type AcceptResult =
  | { readonly ok: true; readonly reason: string; readonly until: string }
  | { readonly ok: false; readonly error: string };

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/**
 * Valide `{ reason, until }`. `reason` : justification non triviale. `until` :
 * date future dans l'horizon maximal. Renvoie la valeur normalisée ou une erreur.
 */
export function parseAccept(body: unknown, nowMs: number): AcceptResult {
  if (!isRecord(body)) return { ok: false, error: 'corps attendu' };

  const reasonRaw = body.reason;
  if (typeof reasonRaw !== 'string') return { ok: false, error: "champ 'reason' (justification) requis" };
  const reason = reasonRaw.trim();
  if (reason.length < REASON_MIN_LEN) return { ok: false, error: `justification trop courte (min ${REASON_MIN_LEN} caractères)` };
  if (reason.length > REASON_MAX_LEN) return { ok: false, error: `justification trop longue (max ${REASON_MAX_LEN} caractères)` };

  const untilRaw = body.until;
  if (typeof untilRaw !== 'string') return { ok: false, error: "champ 'until' (échéance ISO 8601) requis" };
  const until = Date.parse(untilRaw);
  if (Number.isNaN(until)) return { ok: false, error: "'until' n'est pas une date valide" };
  if (until <= nowMs) return { ok: false, error: "'until' doit être dans le futur" };
  if (until - nowMs > ACCEPT_MAX_HORIZON_SECONDS * MS_PER_SECOND) {
    return { ok: false, error: "'until' dépasse l'horizon maximal d'acceptation (365 j)" };
  }
  return { ok: true, reason, until: new Date(until).toISOString() };
}
