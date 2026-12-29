/**
 * OUTBOX DE NOTIFICATIONS — « alerter », dernier maillon après mesurer, noter,
 * livrer. Ce module, pur (aucune E/S), DÉRIVE de façon déterministe les
 * intentions de notification à partir de l'état courant du tenant (posture,
 * dépassements SLA, éléments non assignés). Le service les persiste de manière
 * idempotente (une seule ouverte par kind) puis un dispatcher externe les émet.
 *
 * « Déterministe avant effet » (CLAUDE.md §5) : aucune alerte n'est produite sans
 * un fait mesuré en amont ; mêmes entrées → mêmes intentions.
 */
import type { TenantPosture } from '../dashboard/tenant-posture';
import type { IncidentSlaSummary } from '../incidents/incident-sla';
import type { SlaSummary } from '../vulnerabilities/sla';
import type { LifecycleSummary } from '../incidents/incident-lifecycle';
import type { RemediationSummary } from '../vulnerabilities/remediation';

export type NotificationSeverity = 'info' | 'warning' | 'high' | 'critical';

export interface NotificationIntent {
  readonly kind: string;
  readonly severity: NotificationSeverity;
  readonly subject: string;
  readonly body: string;
}

export interface NotificationState {
  readonly posture: TenantPosture;
  readonly incidentSla: IncidentSlaSummary;
  readonly vulnSla: SlaSummary;
  readonly lifecycle: LifecycleSummary;
  readonly remediation: RemediationSummary;
}

const PRIORITY_BAND = 'P1';
const SEV_CRITICAL = 'S1';
const SEV_HIGH = 'S2';
const NONE = 0;

/**
 * Dérive les intentions de notification de l'état courant. Une intention par
 * motif (kind) en défaut ; aucun doublon. Ordre stable (du plus grave au moins
 * grave) pour un rendu déterministe.
 */
export function deriveNotifications(state: NotificationState): NotificationIntent[] {
  const out: NotificationIntent[] = [];

  // Nouvel incident GRAVE en attente de prise en charge (S1/S2 non acquitté) :
  // alerte immédiate — une attaque détectée (ex. corrélée par SENTINEL) ne doit
  // pas attendre un dépassement SLA pour remonter au client. Compté depuis l'état
  // d'acquittement déjà mesuré (ni nouvelle requête, ni double comptage).
  const s1Open = state.incidentSla.by_severity[SEV_CRITICAL]?.open ?? NONE;
  const s2Open = state.incidentSla.by_severity[SEV_HIGH]?.open ?? NONE;
  const graveOpen = s1Open + s2Open;
  if (graveOpen > NONE) {
    out.push({
      kind: 'incident_critique_ouvert',
      severity: s1Open > NONE ? 'critical' : 'high',
      subject: `${graveOpen} incident(s) grave(s) en attente de prise en charge`,
      body: `Dont ${s1Open} critique(s) (S1) et ${s2Open} élevé(s) (S2). À prendre en charge sans attendre. Voir /v1/incidents/sla.`,
    });
  }

  if (state.incidentSla.overdue > 0) {
    out.push({
      kind: 'incident_ack_overdue',
      severity: 'high',
      subject: `${state.incidentSla.overdue} incident(s) non acquitté(s) dans les délais`,
      body: 'Des incidents ont dépassé leur délai de prise en charge. Voir /v1/incidents/sla.',
    });
  }
  if (state.lifecycle.resolution_overdue > 0) {
    out.push({
      kind: 'incident_resolution_overdue',
      severity: 'high',
      subject: `${state.lifecycle.resolution_overdue} incident(s) non résolu(s) dans les délais`,
      body: 'Des incidents ont dépassé leur délai de résolution. Voir /v1/incidents/metrics.',
    });
  }
  if (state.vulnSla.overdue > 0) {
    const p1 = state.vulnSla.by_band[PRIORITY_BAND]?.overdue ?? 0;
    out.push({
      kind: 'vuln_sla_overdue',
      severity: p1 > 0 ? 'critical' : 'high',
      subject: `${state.vulnSla.overdue} vulnérabilité(s) hors délai de remédiation`,
      body:
        p1 > 0
          ? `Dont ${p1} en priorité P1 — à traiter sans attendre. Voir /v1/vulnerabilities/sla.`
          : 'Des vulnérabilités ont dépassé leur délai SLA. Voir /v1/vulnerabilities/sla.',
    });
  }
  if (state.remediation.unassigned_open > 0) {
    out.push({
      kind: 'vuln_unassigned',
      severity: 'warning',
      subject: `${state.remediation.unassigned_open} vulnérabilité(s) ouverte(s) sans responsable`,
      body: 'Assigner un responsable de remédiation. Voir /v1/vulnerabilities/remediation-metrics.',
    });
  }
  if (state.posture.verdict === 'degraded') {
    out.push({
      kind: 'posture_degraded',
      severity: 'warning',
      subject: 'Posture dégradée',
      body: state.posture.findings.join(' · ') || 'La posture du tenant nécessite une action.',
    });
  }
  return out;
}
