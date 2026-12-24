import type { ChainVerifyResult } from './export-chain';

/**
 * POSTURE DE CONFORMITÉ — agrégation déterministe et sans effet de bord de l'état
 * de la chaîne probante en une vue décisionnelle (RSSI / auditeur) :
 *   intégrité du registre chaîné + scellement/horodatage de la tête + fraîcheur
 *   du dernier ancrage WORM → un verdict unique et des constats explicites.
 *
 * Pur (aucune E/S) pour être testable sans base ni réseau. Le seuil de fraîcheur
 * est aligné sur l'alerte Prometheus d'ancrage (deploy/.../prometheus-rules.yaml).
 */

// 48 h : identique au seuil de l'alerte vigie_anchor_last_success_timestamp_seconds.
export const ANCHOR_FRESH_THRESHOLD_SECONDS = 172800;
const MS_PER_SECOND = 1000;
const AGE_FLOOR_SECONDS = 0;

export type PostureVerdict = 'ok' | 'degraded' | 'broken';

export interface PostureHead {
  readonly head_hash: string | null;
  readonly count: number;
  readonly signed: boolean;
  readonly key_id: string | null;
  readonly timestamped: boolean;
}

export interface PostureInput {
  readonly chain: ChainVerifyResult;
  readonly head: PostureHead;
  readonly lastAnchorAt: string | null; // ISO 8601, ou null si aucun ancrage abouti
  readonly nowMs: number;
}

export interface PostureAnchoring {
  readonly last_success_at: string | null;
  readonly age_seconds: number | null;
  readonly fresh: boolean;
  readonly threshold_seconds: number;
}

export interface PostureReport {
  readonly at: string;
  readonly verdict: PostureVerdict;
  readonly chain: ChainVerifyResult;
  readonly head: PostureHead;
  readonly anchoring: PostureAnchoring;
  readonly findings: readonly string[];
}

function ageSeconds(lastAnchorAt: string | null, nowMs: number): number | null {
  if (lastAnchorAt === null) return null;
  const then = Date.parse(lastAnchorAt);
  if (Number.isNaN(then)) return null;
  return Math.max(AGE_FLOOR_SECONDS, Math.floor((nowMs - then) / MS_PER_SECOND));
}

function rollup(broken: boolean, degraded: boolean): PostureVerdict {
  if (broken) return 'broken';
  if (degraded) return 'degraded';
  return 'ok';
}

/**
 * Construit le rapport de posture. Verdict déterministe :
 *   broken   → le registre chaîné est rompu (preuve non opposable) ;
 *   degraded → registre intègre mais une garantie manque (tête non scellée /
 *              non horodatée, ancrage absent ou trop ancien) ;
 *   ok       → registre intègre et pleinement attesté (ou registre vide).
 */
export function buildPosture(input: PostureInput): PostureReport {
  const { chain, head, lastAnchorAt, nowMs } = input;
  const hasEntries = head.head_hash !== null;
  const age = ageSeconds(lastAnchorAt, nowMs);
  const fresh = age !== null && age <= ANCHOR_FRESH_THRESHOLD_SECONDS;

  const broken = !chain.ok;
  const degraded =
    hasEntries && (!head.signed || !head.timestamped || lastAnchorAt === null || !fresh);

  const candidates: ReadonlyArray<{ readonly when: boolean; readonly msg: string }> = [
    { when: !chain.ok, msg: `chaîne rompue à ${chain.broken_at ?? '?'} (${chain.reason ?? 'raison inconnue'})` },
    { when: !hasEntries, msg: "registre d'export vide (rien à ancrer)" },
    { when: hasEntries && !head.signed, msg: 'tête non scellée (clé de sceau absente)' },
    { when: hasEntries && !head.timestamped, msg: 'tête non horodatée (TSA absente)' },
    { when: hasEntries && lastAnchorAt === null, msg: 'aucun ancrage WORM abouti' },
    {
      when: hasEntries && lastAnchorAt !== null && !fresh,
      msg: `dernier ancrage trop ancien (> ${ANCHOR_FRESH_THRESHOLD_SECONDS} s)`,
    },
  ];
  const findings = candidates.filter((c) => c.when).map((c) => c.msg);

  return {
    at: new Date(nowMs).toISOString(),
    verdict: rollup(broken, degraded),
    chain,
    head,
    anchoring: {
      last_success_at: lastAnchorAt,
      age_seconds: age,
      fresh,
      threshold_seconds: ANCHOR_FRESH_THRESHOLD_SECONDS,
    },
    findings,
  };
}
