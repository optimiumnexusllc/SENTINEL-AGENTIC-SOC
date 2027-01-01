import { buildScorecard, type ScorecardInput } from '../src/dashboard/scorecard';
import type { LifecycleSummary } from '../src/incidents/incident-lifecycle';
import type { IncidentSlaSummary } from '../src/incidents/incident-sla';
import type { RemediationSummary } from '../src/vulnerabilities/remediation';
import type { SlaSummary } from '../src/vulnerabilities/sla';

const NOW = Date.parse('2026-06-01T12:00:00.000Z');
const AT = new Date(NOW).toISOString();
const MTTA = 20;
const MTTR = 120;
const VULN_MTTR = 480;
const TWO = 2;
const PERFECT = 100;
const SCORE_B = 81;
const THREE_FINDINGS = 3;
const MANY_OVERDUE = 30;
const SCORE_A_MINUS = 97;

function lifecycle(over: Partial<LifecycleSummary> = {}): LifecycleSummary {
  return { at: AT, mtta_minutes: MTTA, mttr_minutes: MTTR, resolved: 1, resolution_overdue: 0, unassigned_open: 0, assigned_open: 0, ...over };
}
function incidentSla(over: Partial<IncidentSlaSummary> = {}): IncidentSlaSummary {
  return { at: AT, open: 0, overdue: 0, due_soon: 0, acknowledged: 1, by_severity: {}, ...over };
}
function remediation(over: Partial<RemediationSummary> = {}): RemediationSummary {
  return { at: AT, mttr_minutes: VULN_MTTR, remediated: 1, open: 0, unassigned_open: 0, assigned_open: 0, ...over };
}
function vulnSla(over: Partial<SlaSummary> = {}): SlaSummary {
  return { at: AT, open: 0, overdue: 0, due_soon: 0, on_track: 0, by_band: {}, ...over };
}
function input(over: Partial<ScorecardInput> = {}): ScorecardInput {
  return { incidentLifecycle: lifecycle(), incidentSla: incidentSla(), remediation: remediation(), vulnSla: vulnSla(), ...over };
}

const SCORE_OPEN_SURFACE = 92;

describe('buildScorecard', () => {
  it('note A et score 100 quand tout est en ordre, sans constat', () => {
    const s = buildScorecard(input(), NOW);
    expect(s.score).toBe(PERFECT);
    expect(s.grade).toBe('A');
    expect(s.findings).toHaveLength(0);
    expect(s.incidents.mttr_minutes).toBe(MTTR);
    expect(s.vulnerabilities.mttr_minutes).toBe(VULN_MTTR);
  });

  it('pénalise une surface d’administration ouverte (−8) et le signale', () => {
    const s = buildScorecard(input({ networkAdminSurface: 'open' }), NOW);
    expect(s.score).toBe(SCORE_OPEN_SURFACE);
    expect(s.findings).toContain('surface d’administration ouverte à tous (SSH 22 + API 55000)');
  });

  it('pénalise chaque chaîne d’attaque persistante (−6) et la signale', () => {
    const SCORE_ONE_PERSISTENT = 94;
    const s = buildScorecard(input({ persistentChains: 1 }), NOW);
    expect(s.score).toBe(SCORE_ONE_PERSISTENT);
    expect(s.findings).toContain('1 chaîne(s) d’attaque persistante(s) (campagne active > 24 h)');
  });

  it('cumule la pénalité de persistance par chaîne', () => {
    const SCORE_TWO_PERSISTENT = 88;
    expect(buildScorecard(input({ persistentChains: TWO }), NOW).score).toBe(SCORE_TWO_PERSISTENT);
  });

  it('n’ajoute aucun constat de persistance quand il n’y en a pas', () => {
    const s = buildScorecard(input({ persistentChains: 0 }), NOW);
    expect(s.score).toBe(PERFECT);
    expect(s.findings).toHaveLength(0);
  });

  it('pénalise chaque entité sous campagne multi-techniques (−5) et la signale', () => {
    const SCORE_ONE_CAMPAIGN = 95;
    const s = buildScorecard(input({ multiStageCampaigns: 1 }), NOW);
    expect(s.score).toBe(SCORE_ONE_CAMPAIGN);
    expect(s.findings).toContain('1 entité(s) sous campagne multi-techniques (attaque multi-étapes)');
  });

  it('n’ajoute aucun constat multi-techniques quand il n’y en a pas', () => {
    const s = buildScorecard(input({ multiStageCampaigns: 0 }), NOW);
    expect(s.score).toBe(PERFECT);
    expect(s.findings).toHaveLength(0);
  });

  it('pénalise chaque action 4-eyes au-delà du délai (−4) et la signale', () => {
    const SCORE_ONE_APPROVAL = 96;
    const s = buildScorecard(input({ approvalsOverdue: 1 }), NOW);
    expect(s.score).toBe(SCORE_ONE_APPROVAL);
    expect(s.findings).toContain('1 action(s) SOAR à effet en attente d’approbation au-delà du délai (> 24 h)');
  });

  it('cumule la pénalité d’approbation et n’ajoute rien quand aucune ne dépasse', () => {
    const SCORE_TWO_APPROVAL = 92;
    expect(buildScorecard(input({ approvalsOverdue: TWO }), NOW).score).toBe(SCORE_TWO_APPROVAL);
    const none = buildScorecard(input({ approvalsOverdue: 0 }), NOW);
    expect(none.score).toBe(PERFECT);
    expect(none.findings).toHaveLength(0);
  });

  it('ne pénalise pas une surface restreinte, inconnue ou non remontée', () => {
    expect(buildScorecard(input({ networkAdminSurface: 'restricted' }), NOW).score).toBe(PERFECT);
    expect(buildScorecard(input({ networkAdminSurface: 'unknown' }), NOW).score).toBe(PERFECT);
    expect(buildScorecard(input({ networkAdminSurface: null }), NOW).score).toBe(PERFECT);
    expect(buildScorecard(input(), NOW).score).toBe(PERFECT);
  });

  it('applique les pondérations déterministes des pénalités', () => {
    // 2 ack overdue (×5) + 1 résolution overdue (×5) + 1 vuln SLA overdue (×4) = 19 -> 81 (B)
    const s = buildScorecard(
      input({
        incidentSla: incidentSla({ overdue: TWO, open: TWO }),
        incidentLifecycle: lifecycle({ resolution_overdue: 1 }),
        vulnSla: vulnSla({ overdue: 1, open: 1 }),
      }),
      NOW,
    );
    expect(s.score).toBe(SCORE_B);
    expect(s.grade).toBe('B');
    expect(s.findings.length).toBe(THREE_FINDINGS);
  });

  it('plancher à 0 et note F quand les pénalités dépassent 100', () => {
    const s = buildScorecard(input({ incidentSla: incidentSla({ overdue: MANY_OVERDUE }) }), NOW);
    expect(s.score).toBe(0);
    expect(s.grade).toBe('F');
  });

  it('les non-assignés pèsent moins que les dépassements', () => {
    const s = buildScorecard(
      input({ incidentLifecycle: lifecycle({ unassigned_open: 1 }), remediation: remediation({ unassigned_open: 1, open: 1 }) }),
      NOW,
    );
    // 1×2 (incident) + 1×1 (vuln) = 3 -> 97 (A)
    expect(s.score).toBe(SCORE_A_MINUS);
    expect(s.grade).toBe('A');
    expect(s.vulnerabilities.unassigned_open).toBe(1);
  });
});
