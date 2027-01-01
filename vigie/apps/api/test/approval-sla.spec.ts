import { summarizeApprovalSla, type ApprovalForSla } from '../src/dashboard/approval-sla';
import { buildExecutiveReport, type ReportInput } from '../src/dashboard/report';
import { buildScorecard, type ScorecardInput } from '../src/dashboard/scorecard';
import { buildTenantPosture } from '../src/dashboard/tenant-posture';
import type { LifecycleSummary } from '../src/incidents/incident-lifecycle';
import type { IncidentSlaSummary } from '../src/incidents/incident-sla';
import type { RemediationSummary } from '../src/vulnerabilities/remediation';
import type { SlaSummary } from '../src/vulnerabilities/sla';

const NOW = Date.parse('2027-01-01T12:00:00.000Z');
const AT = new Date(NOW).toISOString();
const MS_PER_HOUR = 3_600_000;
const HOURS_2 = 2;
const HOURS_30 = 30;
const THRESHOLD = 24;
const MTTA = 10;
const MTTR = 60;
const VULN_MTTR = 120;

function ago(hours: number): Date {
  return new Date(NOW - hours * MS_PER_HOUR);
}

const lifecycle: LifecycleSummary = { at: AT, mtta_minutes: MTTA, mttr_minutes: MTTR, resolved: 1, resolution_overdue: 0, unassigned_open: 0, assigned_open: 0 };
const incidentSla: IncidentSlaSummary = { at: AT, open: 0, overdue: 0, due_soon: 0, acknowledged: 1, by_severity: {} };
const remediation: RemediationSummary = { at: AT, mttr_minutes: VULN_MTTR, remediated: 1, open: 0, unassigned_open: 0, assigned_open: 0 };
const vulnSla: SlaSummary = { at: AT, open: 0, overdue: 0, due_soon: 0, on_track: 0, by_band: {} };

function reportInput(pendingApprovals: readonly ApprovalForSla[]): ReportInput {
  const scInput: ScorecardInput = { incidentLifecycle: lifecycle, incidentSla, remediation, vulnSla, networkAdminSurface: null };
  return {
    tenant: 'tenant-x',
    scorecard: buildScorecard(scInput, NOW),
    posture: buildTenantPosture(vulnSla.overdue, incidentSla.overdue),
    incidentSla,
    vulnSla,
    lifecycle,
    remediation,
    networkAdminSurface: null,
    pendingApprovals,
  };
}

const matches = (lines: readonly string[], needle: string): boolean => lines.some((l) => l.includes(needle));

describe('summarizeApprovalSla', () => {
  it('mesure l’attente, la plus ancienne et les dépassements de seuil', () => {
    const items: ApprovalForSla[] = [
      { risk: 'high', createdAt: ago(HOURS_30) },
      { risk: 'low', createdAt: ago(HOURS_2) },
    ];
    const sla = summarizeApprovalSla(items, NOW, THRESHOLD);
    expect(sla.pending).toBe(HOURS_2);
    expect(sla.oldestAgeHours).toBe(HOURS_30);
    expect(sla.breaching).toBe(1);
  });

  it('file vide -> rien en attente, pas d’âge', () => {
    const sla = summarizeApprovalSla([], NOW, THRESHOLD);
    expect(sla.pending).toBe(0);
    expect(sla.oldestAgeHours).toBeNull();
    expect(sla.breaching).toBe(0);
  });
});

describe('synthèse narrative — gouvernance (file 4-eyes)', () => {
  it('signale un dépassement de seuil d’approbation', () => {
    const report = buildExecutiveReport(reportInput([{ risk: 'high', createdAt: ago(HOURS_30) }]), NOW);
    expect(matches(report.summary, 'Gouvernance :')).toBe(true);
    expect(matches(report.summary, 'au-delà de')).toBe(true);
  });

  it('mentionne l’attente sans seuil dépassé', () => {
    const report = buildExecutiveReport(reportInput([{ risk: 'low', createdAt: ago(HOURS_2) }]), NOW);
    expect(matches(report.summary, 'Gouvernance :')).toBe(true);
    expect(matches(report.summary, 'au-delà de')).toBe(false);
  });

  it('aucune ligne gouvernance quand la file est vide', () => {
    const report = buildExecutiveReport(reportInput([]), NOW);
    expect(matches(report.summary, 'Gouvernance :')).toBe(false);
  });
});
