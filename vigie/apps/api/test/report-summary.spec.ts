import { buildExecutiveReport, type ReportInput } from '../src/dashboard/report';
import { buildScorecard, type ScorecardInput } from '../src/dashboard/scorecard';
import { buildTenantPosture } from '../src/dashboard/tenant-posture';
import type { AdminSurface } from '../src/network-posture/network-posture.service';
import type { LifecycleSummary } from '../src/incidents/incident-lifecycle';
import type { IncidentSlaSummary } from '../src/incidents/incident-sla';
import type { RemediationSummary } from '../src/vulnerabilities/remediation';
import type { SlaSummary } from '../src/vulnerabilities/sla';

const NOW = Date.parse('2026-06-01T12:00:00.000Z');
const AT = new Date(NOW).toISOString();
const MTTA = 20;
const MTTR = 120;
const VULN_MTTR = 480;

const lifecycle: LifecycleSummary = { at: AT, mtta_minutes: MTTA, mttr_minutes: MTTR, resolved: 1, resolution_overdue: 0, unassigned_open: 0, assigned_open: 0 };
const incidentSla: IncidentSlaSummary = { at: AT, open: 0, overdue: 0, due_soon: 0, acknowledged: 1, by_severity: {} };
const remediation: RemediationSummary = { at: AT, mttr_minutes: VULN_MTTR, remediated: 1, open: 0, unassigned_open: 0, assigned_open: 0 };
const vulnSla: SlaSummary = { at: AT, open: 0, overdue: 0, due_soon: 0, on_track: 0, by_band: {} };

function reportInput(surface: AdminSurface | null): ReportInput {
  const scInput: ScorecardInput = { incidentLifecycle: lifecycle, incidentSla, remediation, vulnSla, networkAdminSurface: surface };
  return {
    tenant: 'tenant-x',
    scorecard: buildScorecard(scInput, NOW),
    posture: buildTenantPosture(vulnSla.overdue, incidentSla.overdue),
    incidentSla,
    vulnSla,
    lifecycle,
    remediation,
    networkAdminSurface: surface,
  };
}

const matches = (lines: readonly string[], needle: string): boolean => lines.some((l) => l.includes(needle));

describe('synthèse narrative — posture réseau', () => {
  it('signale une surface d’administration ouverte dans la narrative', () => {
    const report = buildExecutiveReport(reportInput('open'), NOW);
    expect(matches(report.summary, 'surface d’administration ouverte à tous')).toBe(true);
    expect(matches(report.summary, 'pèse sur la note')).toBe(true);
  });

  it('indique la conformité quand la surface est restreinte', () => {
    const report = buildExecutiveReport(reportInput('restricted'), NOW);
    expect(matches(report.summary, 'surface d’administration restreinte')).toBe(true);
  });

  it('n’ajoute pas de ligne d’exposition quand la posture est inconnue ou non remontée', () => {
    expect(matches(buildExecutiveReport(reportInput('unknown'), NOW).summary, 'Exposition :')).toBe(false);
    expect(matches(buildExecutiveReport(reportInput(null), NOW).summary, 'Exposition :')).toBe(false);
  });
});

describe('rapport exécutif — historique de posture figé', () => {
  it('embarque le journal des changements de posture (preuve d’audit)', () => {
    const events = [
      { admin_surface: 'open' as const, admin_cidr: null, recorded_at: '2026-05-20T10:00:00.000Z' },
      { admin_surface: 'restricted' as const, admin_cidr: '10.0.0.0/8', recorded_at: '2026-05-10T09:00:00.000Z' },
    ];
    const report = buildExecutiveReport({ ...reportInput('open'), postureHistory: events }, NOW);
    expect(report.posture_history).toHaveLength(events.length);
    expect(report.posture_history[0].admin_surface).toBe('open');
  });

  it('expose un journal vide quand aucun changement n’est connu', () => {
    expect(buildExecutiveReport(reportInput(null), NOW).posture_history).toHaveLength(0);
  });
});
