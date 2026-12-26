import { ANCHOR_FRESH_THRESHOLD_SECONDS } from './posture';

/**
 * SANTÉ OPÉRATIONNELLE DE LA PLATEFORME (capstone). Agrège, pour l'exploitant, les
 * TROIS fronts de supervision de la promesse SOC-as-a-Service en un verdict unique :
 *   - ancrage probant frais (la piste d'audit reste opposable) ;
 *   - renseignement CTI à jour (la priorisation repose sur de l'intel fraîche) ;
 *   - SLA de remédiation tenus (aucun dépassement sur le parc).
 *
 * Pur (aucune E/S), déterministe. Distinct de /compliance/posture (intégrité de la
 * chaîne probante) et des sondes k8s publiques : vue ops authentifiée, chiffrée.
 */
const MS_PER_SECOND = 1000;
const AGE_FLOOR_SECONDS = 0;

export type HealthVerdict = 'ok' | 'degraded';

export interface HealthInput {
  readonly lastAnchorAt: string | null;
  readonly cti: { readonly total: number; readonly stale: number };
  readonly sla: { readonly open: number; readonly overdue: number; readonly dueSoon: number };
  readonly nowMs: number;
}

export interface HealthReport {
  readonly at: string;
  readonly verdict: HealthVerdict;
  readonly fronts: {
    readonly anchoring: { readonly last_success_at: string | null; readonly age_seconds: number | null; readonly fresh: boolean };
    readonly cti: { readonly total: number; readonly stale: number };
    readonly sla: { readonly open: number; readonly overdue: number; readonly due_soon: number };
  };
  readonly findings: readonly string[];
}

function anchorAgeSeconds(lastAnchorAt: string | null, nowMs: number): number | null {
  if (lastAnchorAt === null) return null;
  const then = Date.parse(lastAnchorAt);
  if (Number.isNaN(then)) return null;
  return Math.max(AGE_FLOOR_SECONDS, Math.floor((nowMs - then) / MS_PER_SECOND));
}

/**
 * Construit le rapport de santé. verdict=degraded si un front est en défaut :
 * ancrage obsolète (il y a déjà eu un ancrage mais trop ancien), au moins un
 * signal CTI périmé, ou au moins une vulnérabilité en dépassement de SLA.
 * Un parc sans ancrage (jamais ancré) n'est pas « dégradé » de ce seul fait.
 */
export function buildPlatformHealth(input: HealthInput): HealthReport {
  const { lastAnchorAt, cti, sla, nowMs } = input;
  const age = anchorAgeSeconds(lastAnchorAt, nowMs);
  const fresh = age !== null && age <= ANCHOR_FRESH_THRESHOLD_SECONDS;
  const anchorDegraded = lastAnchorAt !== null && !fresh;

  const candidates: ReadonlyArray<{ readonly when: boolean; readonly msg: string }> = [
    { when: anchorDegraded, msg: `ancrage probant obsolète (> ${ANCHOR_FRESH_THRESHOLD_SECONDS} s)` },
    { when: cti.stale > 0, msg: `${cti.stale} signal(aux) CTI périmé(s)` },
    { when: sla.overdue > 0, msg: `${sla.overdue} vulnérabilité(s) en dépassement de SLA` },
  ];
  const findings = candidates.filter((c) => c.when).map((c) => c.msg);
  const verdict: HealthVerdict = findings.length === 0 ? 'ok' : 'degraded';

  return {
    at: new Date(nowMs).toISOString(),
    verdict,
    fronts: {
      anchoring: { last_success_at: lastAnchorAt, age_seconds: age, fresh },
      cti: { total: cti.total, stale: cti.stale },
      sla: { open: sla.open, overdue: sla.overdue, due_soon: sla.dueSoon },
    },
    findings,
  };
}
