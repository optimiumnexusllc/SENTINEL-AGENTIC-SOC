import {
  ackStatus,
  ackMinutesFor,
  ackSecondsFor,
  summarizeIncidentSla,
  ACK_DUE_SOON_SECONDS,
  type IncidentSlaRow,
} from '../src/incidents/incident-sla';

const NOW_MS = Date.parse('2026-12-26T12:00:00.000Z');
const MS_PER_SECOND = 1000;
const HOUR_SECONDS = 3600;
const HOURS_PAST = 2;
const HOURS_FAR = 6;
const PAST = HOURS_PAST * HOUR_SECONDS;
const SOON = 300; // 5 min < fenêtre 15 min
const FAR = HOURS_FAR * HOUR_SECONDS;
const TWO = 2;
const FOUR = 4;
const MIN_S1 = 15;
const MIN_S4 = 1440;
const SECONDS_PER_MINUTE = 60;

function at(offsetSeconds: number): string {
  return new Date(NOW_MS + offsetSeconds * MS_PER_SECOND).toISOString();
}

describe('délai d’acquittement par gravité', () => {
  it('S1 le plus serré, défaut le plus large pour une gravité inconnue', () => {
    expect(ackMinutesFor('S1')).toBe(MIN_S1);
    expect(ackMinutesFor('S9')).toBe(MIN_S4);
    expect(ackSecondsFor('S1')).toBe(MIN_S1 * SECONDS_PER_MINUTE);
  });
});

describe('ackStatus', () => {
  it('acknowledged dès qu’il y a un horodatage d’acquittement', () => {
    expect(ackStatus(at(-PAST), at(-SOON), 'open', NOW_MS)).toBe('acknowledged');
  });

  it('overdue quand l’échéance est passée et l’incident ouvert, non acquitté', () => {
    expect(ackStatus(at(-PAST), null, 'open', NOW_MS)).toBe('overdue');
    expect(ackStatus(at(-PAST), null, 'triage', NOW_MS)).toBe('overdue');
  });

  it('due_soon dans la fenêtre, on_track au-delà et sans échéance', () => {
    expect(ackStatus(at(SOON), null, 'open', NOW_MS)).toBe('due_soon');
    expect(ackStatus(at(ACK_DUE_SOON_SECONDS), null, 'open', NOW_MS)).toBe('due_soon'); // borne inclusive
    expect(ackStatus(at(FAR), null, 'open', NOW_MS)).toBe('on_track');
    expect(ackStatus(null, null, 'open', NOW_MS)).toBe('on_track');
  });

  it('closed quand l’incident n’attend plus de prise en charge', () => {
    expect(ackStatus(at(-PAST), null, 'contained', NOW_MS)).toBe('closed');
    expect(ackStatus(at(-PAST), null, 'closed', NOW_MS)).toBe('closed');
  });
});

describe('summarizeIncidentSla', () => {
  const rows: IncidentSlaRow[] = [
    { ack_due: at(-PAST), acknowledged_at: null, status: 'open', severity: 'S1' }, // overdue S1
    { ack_due: at(-PAST), acknowledged_at: null, status: 'triage', severity: 'S2' }, // overdue S2
    { ack_due: at(SOON), acknowledged_at: null, status: 'open', severity: 'S1' }, // due_soon S1
    { ack_due: at(FAR), acknowledged_at: null, status: 'open', severity: 'S3' }, // on_track
    { ack_due: at(-PAST), acknowledged_at: at(-SOON), status: 'open', severity: 'S1' }, // acknowledged
    { ack_due: at(-PAST), acknowledged_at: null, status: 'closed', severity: 'S1' }, // closed -> ignoré
  ];

  it('compte attente, dépassements, proches et acquittés', () => {
    const s = summarizeIncidentSla(rows, NOW_MS);
    expect(s.open).toBe(FOUR); // 6 - 1 acquitté - 1 clos
    expect(s.overdue).toBe(TWO);
    expect(s.due_soon).toBe(1);
    expect(s.acknowledged).toBe(1);
  });

  it('ventile les dépassements par gravité', () => {
    const s = summarizeIncidentSla(rows, NOW_MS);
    expect(s.by_severity.S1).toEqual({ open: TWO, overdue: 1 });
    expect(s.by_severity.S2).toEqual({ open: 1, overdue: 1 });
    expect(s.by_severity.S4).toEqual({ open: 0, overdue: 0 });
  });
});
