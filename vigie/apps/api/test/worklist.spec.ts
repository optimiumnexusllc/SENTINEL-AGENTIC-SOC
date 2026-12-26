import { buildWorklist, type VulnWorkRow, type IncidentWorkRow } from '../src/dashboard/worklist';

const NOW = Date.parse('2026-06-01T12:00:00.000Z');
const MS_PER_SECOND = 1000;
const SECONDS_PER_HOUR = 3600;
const ONE_HOUR_MS = SECONDS_PER_HOUR * MS_PER_SECOND;
const THREE = 3;
const TWO = 2;

function iso(deltaMs: number): string {
  return new Date(NOW + deltaMs).toISOString();
}

function vuln(over: Partial<VulnWorkRow>): VulnWorkRow {
  return { id: 'v', cve: 'CVE-2026-0001', band: 'P1', sla_due: iso(-ONE_HOUR_MS), state: 'open', ...over };
}

function incident(over: Partial<IncidentWorkRow>): IncidentWorkRow {
  return {
    id: 'i',
    ref: 'WZ-1',
    severity: 'S1',
    ack_due: iso(-ONE_HOUR_MS),
    acknowledged_at: null,
    status: 'open',
    ...over,
  };
}

describe('buildWorklist', () => {
  it('rend des listes vides quand rien n’est en dépassement', () => {
    const w = buildWorklist(
      [vuln({ sla_due: iso(ONE_HOUR_MS) })],
      [incident({ ack_due: iso(ONE_HOUR_MS) })],
      NOW,
    );
    expect(w.vulnerabilities).toHaveLength(0);
    expect(w.incidents).toHaveLength(0);
    expect(w.at).toBe(new Date(NOW).toISOString());
  });

  it('liste une vulnérabilité hors délai avec son retard en secondes', () => {
    const w = buildWorklist([vuln({ id: 'v1' })], [], NOW);
    expect(w.vulnerabilities).toHaveLength(1);
    expect(w.vulnerabilities[0].id).toBe('v1');
    expect(w.vulnerabilities[0].overdue_seconds).toBe(SECONDS_PER_HOUR);
  });

  it('liste un incident non acquitté hors délai', () => {
    const w = buildWorklist([], [incident({ id: 'i1' })], NOW);
    expect(w.incidents).toHaveLength(1);
    expect(w.incidents[0].ref).toBe('WZ-1');
    expect(w.incidents[0].overdue_seconds).toBe(SECONDS_PER_HOUR);
  });

  it('trie du plus en retard au moins en retard', () => {
    const w = buildWorklist(
      [
        vuln({ id: 'recent', sla_due: iso(-ONE_HOUR_MS) }),
        vuln({ id: 'ancien', sla_due: iso(-THREE * ONE_HOUR_MS) }),
      ],
      [],
      NOW,
    );
    expect(w.vulnerabilities.map((v) => v.id)).toEqual(['ancien', 'recent']);
  });

  it('exclut un incident déjà acquitté et une vuln résolue', () => {
    const w = buildWorklist(
      [vuln({ state: 'resolved' })],
      [incident({ acknowledged_at: iso(-ONE_HOUR_MS) })],
      NOW,
    );
    expect(w.vulnerabilities).toHaveLength(0);
    expect(w.incidents).toHaveLength(0);
  });

  it('inclut une acceptation de risque expirée (ré-entrée au SLA)', () => {
    const w = buildWorklist(
      [vuln({ state: 'accepted', accepted_until: iso(-TWO * ONE_HOUR_MS), sla_due: iso(-ONE_HOUR_MS) })],
      [],
      NOW,
    );
    expect(w.vulnerabilities).toHaveLength(1);
  });
});
