import { buildExecutiveReport, type ReportInput } from '../src/dashboard/report';
import type { Scorecard } from '../src/dashboard/scorecard';
import type { TenantPosture } from '../src/dashboard/tenant-posture';
import type { IncidentSlaSummary } from '../src/incidents/incident-sla';
import type { SlaSummary } from '../src/vulnerabilities/sla';
import type { LifecycleSummary } from '../src/incidents/incident-lifecycle';
import type { RemediationSummary } from '../src/vulnerabilities/remediation';

const NOW = Date.parse('2026-06-01T12:00:00.000Z');
const AT = new Date(NOW).toISOString();
const MTTA = 20;
const MTTR = 120;
const VULN_MTTR = 480;
const SCORE_A = 100;
const SCORE_C = 72;
const TWO = 2;

const scorecard = (grade: string, score: number): Scorecard => ({
  at: AT, grade: grade as Scorecard['grade'], score,
  incidents: { mtta_minutes: MTTA, mttr_minutes: MTTR, ack_overdue: 0, resolution_overdue: 0, unassigned_open: 0 },
  vulnerabilities: { mttr_minutes: VULN_MTTR, open: 0, sla_overdue: 0, unassigned_open: 0 },
  findings: [],
});
const posture = (verdict: TenantPosture['verdict']): TenantPosture => ({ verdict, sla_overdue: 0, incidents_overdue: 0, findings: [] });
const incidentSla = (overdue = 0): IncidentSlaSummary => ({ at: AT, open: 0, overdue, due_soon: 0, acknowledged: 1, by_severity: {} });
const lifecycle = (resolutionOverdue = 0): LifecycleSummary => ({ at: AT, mtta_minutes: MTTA, mttr_minutes: MTTR, resolved: 1, resolution_overdue: resolutionOverdue, unassigned_open: 0, assigned_open: 0 });
const remediation = (): RemediationSummary => ({ at: AT, mttr_minutes: VULN_MTTR, remediated: 1, open: 0, unassigned_open: 0, assigned_open: 0 });
const vulnSla = (overdue = 0, p1Overdue = 0): SlaSummary => ({
  at: AT, open: overdue, overdue, due_soon: 0, on_track: 0,
  by_band: { P1: { open: p1Overdue, overdue: p1Overdue } },
});

function input(over: Partial<ReportInput> = {}): ReportInput {
  return {
    tenant: 't-corp', scorecard: scorecard('A', SCORE_A), posture: posture('ok'),
    incidentSla: incidentSla(), vulnSla: vulnSla(), lifecycle: lifecycle(), remediation: remediation(),
    ...over,
  };
}

describe('buildExecutiveReport', () => {
  it('produit le titre, la note et les sections consolidées', () => {
    const r = buildExecutiveReport(input(), NOW);
    expect(r.title).toBe('Rapport de sécurité — t-corp');
    expect(r.grade).toBe('A');
    expect(r.score).toBe(SCORE_A);
    expect(r.incidents.mttr_minutes).toBe(MTTR);
    expect(r.vulnerabilities.mttr_minutes).toBe(VULN_MTTR);
    expect(r.generated_at).toBe(AT);
  });

  it('résume une posture nominale sans dépassement', () => {
    const r = buildExecutiveReport(input(), NOW);
    expect(r.summary.some((l) => l.includes('posture nominale'))).toBe(true);
  });

  it('priorise les vulnérabilités P1 hors délai dans la synthèse', () => {
    const r = buildExecutiveReport(
      input({ scorecard: scorecard('C', SCORE_C), posture: posture('degraded'), vulnSla: vulnSla(TWO, 1) }),
      NOW,
    );
    expect(r.summary.some((l) => l.includes('P1') && l.includes('sans attendre'))).toBe(true);
    expect(r.summary.some((l) => l.includes('posture nominale'))).toBe(false);
  });

  it('indique « non mesuré » quand un MTTR est null (pas 0)', () => {
    const noMttr: LifecycleSummary = { ...lifecycle(), mttr_minutes: null };
    const r = buildExecutiveReport(input({ lifecycle: noMttr }), NOW);
    expect(r.summary.some((l) => l.includes('MTTR non mesuré'))).toBe(true);
  });
});
