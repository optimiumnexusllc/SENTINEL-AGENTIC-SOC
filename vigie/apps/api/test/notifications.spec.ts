import { deriveNotifications, type NotificationState } from '../src/notifications/notifications';
import type { TenantPosture } from '../src/dashboard/tenant-posture';
import type { IncidentSlaSummary } from '../src/incidents/incident-sla';
import type { SlaSummary } from '../src/vulnerabilities/sla';
import type { LifecycleSummary } from '../src/incidents/incident-lifecycle';
import type { RemediationSummary } from '../src/vulnerabilities/remediation';

const AT = '2026-06-01T12:00:00.000Z';
const TWO = 2;
const THREE = 3;

const posture = (verdict: TenantPosture['verdict'], findings: string[] = []): TenantPosture => ({ verdict, sla_overdue: 0, incidents_overdue: 0, findings });
const incidentSla = (overdue = 0): IncidentSlaSummary => ({ at: AT, open: overdue, overdue, due_soon: 0, acknowledged: 0, by_severity: {} });
const lifecycle = (resolutionOverdue = 0): LifecycleSummary => ({ at: AT, mtta_minutes: null, mttr_minutes: null, resolved: 0, resolution_overdue: resolutionOverdue, unassigned_open: 0, assigned_open: 0 });
const remediation = (unassigned = 0): RemediationSummary => ({ at: AT, mttr_minutes: null, remediated: 0, open: unassigned, unassigned_open: unassigned, assigned_open: 0 });
const vulnSla = (overdue = 0, p1 = 0): SlaSummary => ({ at: AT, open: overdue, overdue, due_soon: 0, on_track: 0, by_band: { P1: { open: p1, overdue: p1 } } });

function state(over: Partial<NotificationState> = {}): NotificationState {
  return { posture: posture('ok'), incidentSla: incidentSla(), vulnSla: vulnSla(), lifecycle: lifecycle(), remediation: remediation(), ...over };
}

describe('deriveNotifications', () => {
  it('aucune notification quand tout est en ordre', () => {
    expect(deriveNotifications(state())).toHaveLength(0);
  });

  it('une intention par motif en défaut, sans doublon de kind', () => {
    const out = deriveNotifications(
      state({
        incidentSla: incidentSla(TWO),
        lifecycle: lifecycle(1),
        vulnSla: vulnSla(THREE, 0),
        remediation: remediation(1),
        posture: posture('degraded', ['x']),
      }),
    );
    const kinds = out.map((n) => n.kind);
    expect(new Set(kinds).size).toBe(kinds.length);
    expect(kinds).toEqual(
      expect.arrayContaining(['incident_ack_overdue', 'incident_resolution_overdue', 'vuln_sla_overdue', 'vuln_unassigned', 'posture_degraded']),
    );
  });

  it('élève la sévérité à critical quand des P1 sont hors délai', () => {
    const out = deriveNotifications(state({ vulnSla: vulnSla(TWO, 1) }));
    const vuln = out.find((n) => n.kind === 'vuln_sla_overdue');
    expect(vuln?.severity).toBe('critical');
    expect(vuln?.body).toContain('P1');
  });

  it('alerte sur un incident grave non acquitté (S2) avant tout dépassement SLA', () => {
    const sla: IncidentSlaSummary = { at: AT, open: 1, overdue: 0, due_soon: 0, acknowledged: 0, by_severity: { S2: { open: 1, overdue: 0 } } };
    const out = deriveNotifications(state({ incidentSla: sla }));
    const n = out.find((x) => x.kind === 'incident_critique_ouvert');
    expect(n).toBeDefined();
    expect(n?.severity).toBe('high');
    // Aucun dépassement : seule l'alerte « grave ouvert » est émise.
    expect(out.map((x) => x.kind)).not.toContain('incident_ack_overdue');
  });

  it('élève à critical quand un incident S1 est en attente', () => {
    const sla: IncidentSlaSummary = { at: AT, open: 1, overdue: 0, due_soon: 0, acknowledged: 0, by_severity: { S1: { open: 1, overdue: 0 } } };
    const n = deriveNotifications(state({ incidentSla: sla })).find((x) => x.kind === 'incident_critique_ouvert');
    expect(n?.severity).toBe('critical');
  });

  it('reste déterministe : mêmes entrées -> mêmes intentions', () => {
    const s = state({ incidentSla: incidentSla(1) });
    expect(deriveNotifications(s)).toEqual(deriveNotifications(s));
  });
});
