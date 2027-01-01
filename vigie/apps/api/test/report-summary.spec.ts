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

describe('synthèse narrative — menace (campagne persistante)', () => {
  const DETECTION_COUNT = 3;
  const TWO_CAMPAIGNS = 2;
  const chain = (technique: string, spanDays: number, lastIso: string) => ({
    technique, first_seen: '2026-05-01T00:00:00.000Z', last_seen: lastIso, span_days: spanDays, count: DETECTION_COUNT,
  });

  it('nomme la campagne active (technique + durée) dans la narrative direction', () => {
    const SPAN = 2;
    const report = buildExecutiveReport(
      { ...reportInput(null), attackPersistence: { count: 1, chains: [chain('T1110', SPAN, '2026-05-30T00:00:00.000Z')] } },
      NOW,
    );
    expect(matches(report.summary, 'Menace : campagne d’attaque active sur T1110 depuis 2 j')).toBe(true);
    expect(matches(report.summary, 'compromission possible en cours')).toBe(true);
  });

  it('agrège plusieurs campagnes en nommant la plus récemment active', () => {
    const SPAN_A = 9;
    const SPAN_B = 4;
    const report = buildExecutiveReport(
      {
        ...reportInput(null),
        attackPersistence: {
          count: TWO_CAMPAIGNS,
          chains: [chain('T1041', SPAN_A, '2026-05-31T10:00:00.000Z'), chain('T1110', SPAN_B, '2026-05-28T10:00:00.000Z')],
        },
      },
      NOW,
    );
    expect(matches(report.summary, '2 campagnes d’attaque actives (la plus récente sur T1041 depuis 9 j)')).toBe(true);
  });

  it('aucune ligne « Menace » sans campagne persistante', () => {
    expect(matches(buildExecutiveReport(reportInput(null), NOW).summary, 'Menace :')).toBe(false);
    const empty = buildExecutiveReport({ ...reportInput(null), attackPersistence: { count: 0, chains: [] } }, NOW);
    expect(matches(empty.summary, 'Menace :')).toBe(false);
  });

  const campaign = (entity: string, stageCount: number) => ({
    entity, techniques: [], stageCount, count: stageCount, multiStage: true,
    first_seen: '2026-05-01T00:00:00.000Z', last_seen: '2026-05-30T00:00:00.000Z', span_days: DETECTION_COUNT,
  });

  it('nomme la campagne multi-techniques (largeur) dans la narrative direction', () => {
    const STAGES = 3;
    const report = buildExecutiveReport(
      { ...reportInput(null), attackBreadth: { count: 1, campaigns: [campaign('203.0.113.5', STAGES)] } },
      NOW,
    );
    expect(matches(report.summary, 'Menace (largeur) : entité 203.0.113.5 visée par 3 techniques distinctes')).toBe(true);
    expect(matches(report.summary, 'attaque multi-étapes')).toBe(true);
  });

  it('agrège plusieurs campagnes multi-techniques en nommant la plus large', () => {
    const STAGES_A = 4;
    const STAGES_B = 3;
    const report = buildExecutiveReport(
      {
        ...reportInput(null),
        attackBreadth: { count: TWO_CAMPAIGNS, campaigns: [campaign('203.0.113.9', STAGES_A), campaign('203.0.113.5', STAGES_B)] },
      },
      NOW,
    );
    expect(matches(report.summary, '2 entités sous campagne multi-techniques (la plus large : 203.0.113.9, 4 techniques)')).toBe(true);
  });

  it('aucune ligne « Menace (largeur) » sans campagne multi-techniques', () => {
    expect(matches(buildExecutiveReport(reportInput(null), NOW).summary, 'Menace (largeur) :')).toBe(false);
    const empty = buildExecutiveReport({ ...reportInput(null), attackBreadth: { count: 0, campaigns: [] } }, NOW);
    expect(matches(empty.summary, 'Menace (largeur) :')).toBe(false);
  });
});
