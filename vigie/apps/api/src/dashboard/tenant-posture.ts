/**
 * POSTURE OPÉRATIONNELLE DU TENANT. Pendant, côté client, du capstone plateforme :
 * un verdict unique « suis-je dans les clous ? » à partir des dépassements de SLA
 * du tenant — remédiation (vulnérabilités) et acquittement (incidents). Pur et
 * déterministe. Le front CTI et l'ancrage sont globaux (plateforme), donc hors
 * de cette vue tenant.
 */
export type TenantVerdict = 'ok' | 'degraded';

export interface TenantPosture {
  readonly verdict: TenantVerdict;
  readonly sla_overdue: number;
  readonly incidents_overdue: number;
  readonly findings: readonly string[];
}

/** Construit la posture tenant à partir des compteurs de dépassement. */
export function buildTenantPosture(slaOverdue: number, incidentsOverdue: number): TenantPosture {
  const candidates: ReadonlyArray<{ readonly when: boolean; readonly msg: string }> = [
    { when: slaOverdue > 0, msg: `${slaOverdue} vulnérabilité(s) en dépassement de SLA` },
    { when: incidentsOverdue > 0, msg: `${incidentsOverdue} incident(s) non acquitté(s) dans les délais` },
  ];
  const findings = candidates.filter((c) => c.when).map((c) => c.msg);
  return {
    verdict: findings.length === 0 ? 'ok' : 'degraded',
    sla_overdue: slaOverdue,
    incidents_overdue: incidentsOverdue,
    findings,
  };
}
