import { slaStatus, summarizeSla, SLA_DUE_SOON_SECONDS, type SlaRow } from '../src/vulnerabilities/sla';

const NOW_MS = Date.parse('2026-12-25T12:00:00.000Z');
const MS_PER_SECOND = 1000;
const HOUR_SECONDS = 3600;
const HOURS_PER_DAY = 24;
const DAY_SECONDS = HOURS_PER_DAY * HOUR_SECONDS;
const HOURS_PAST = 48;
const DAYS_FAR = 10;
const PAST_SECONDS = HOURS_PAST * HOUR_SECONDS;
const SOON_SECONDS = DAY_SECONDS; // 24 h < 72 h
const FAR_SECONDS = DAYS_FAR * DAY_SECONDS; // > 72 h
const TWO = 2;
const FIVE = 5;

function at(offsetSeconds: number): string {
  return new Date(NOW_MS + offsetSeconds * MS_PER_SECOND).toISOString();
}

describe('slaStatus', () => {
  it('overdue quand l’échéance est passée et l’état ouvert', () => {
    expect(slaStatus(at(-PAST_SECONDS), 'open', NOW_MS)).toBe('overdue');
    expect(slaStatus(at(-PAST_SECONDS), 'in_progress', NOW_MS)).toBe('overdue');
  });

  it('due_soon dans la fenêtre de 72 h', () => {
    expect(slaStatus(at(SOON_SECONDS), 'open', NOW_MS)).toBe('due_soon');
    expect(slaStatus(at(SLA_DUE_SOON_SECONDS), 'open', NOW_MS)).toBe('due_soon'); // borne inclusive
  });

  it('on_track au-delà de la fenêtre, et sans échéance', () => {
    expect(slaStatus(at(FAR_SECONDS), 'open', NOW_MS)).toBe('on_track');
    expect(slaStatus(null, 'open', NOW_MS)).toBe('on_track');
  });

  it('closed dès que l’état n’est plus soumis au SLA (même en dépassement)', () => {
    expect(slaStatus(at(-PAST_SECONDS), 'resolved', NOW_MS)).toBe('closed');
    expect(slaStatus(at(-PAST_SECONDS), 'mitigated', NOW_MS)).toBe('closed');
    // Acceptation SANS échéance connue (hérité) : hors SLA.
    expect(slaStatus(at(-PAST_SECONDS), 'accepted', NOW_MS)).toBe('closed');
  });

  it('acceptation en cours (échéance future) : hors SLA (closed)', () => {
    expect(slaStatus(at(-PAST_SECONDS), 'accepted', NOW_MS, at(FAR_SECONDS))).toBe('closed');
  });

  it('acceptation EXPIRÉE : ré-entrée dans le SLA (overdue si échéance passée)', () => {
    // accepted_until dans le passé -> la vulnérabilité redevient soumise au SLA ;
    // son sla_due étant lui aussi passé, elle est en dépassement.
    expect(slaStatus(at(-PAST_SECONDS), 'accepted', NOW_MS, at(-PAST_SECONDS))).toBe('overdue');
  });
});

describe('summarizeSla', () => {
  const rows: SlaRow[] = [
    { sla_due: at(-PAST_SECONDS), state: 'open', band: 'P1' }, // overdue P1
    { sla_due: at(-PAST_SECONDS), state: 'in_progress', band: 'P2' }, // overdue P2
    { sla_due: at(SOON_SECONDS), state: 'open', band: 'P1' }, // due_soon P1
    { sla_due: at(FAR_SECONDS), state: 'open', band: 'P3' }, // on_track
    { sla_due: at(-PAST_SECONDS), state: 'resolved', band: 'P1' }, // closed -> ignoré
    { sla_due: null, state: 'open', band: null }, // on_track, bande inconnue ignorée du ventilé
  ];

  it('compte les ouverts, dépassements et échéances proches', () => {
    const s = summarizeSla(rows, NOW_MS);
    expect(s.open).toBe(FIVE); // 6 - 1 closed
    expect(s.overdue).toBe(TWO);
    expect(s.due_soon).toBe(1);
    expect(s.on_track).toBe(TWO);
    expect(s.at).toBe(new Date(NOW_MS).toISOString());
  });

  it('ventile les dépassements par bande, bandes absentes à zéro', () => {
    const s = summarizeSla(rows, NOW_MS);
    expect(s.by_band.P1).toEqual({ open: TWO, overdue: 1 });
    expect(s.by_band.P2).toEqual({ open: 1, overdue: 1 });
    expect(s.by_band.P3).toEqual({ open: 1, overdue: 0 });
    expect(s.by_band.P4).toEqual({ open: 0, overdue: 0 });
  });

  it('résumé vide pour aucune vulnérabilité', () => {
    const s = summarizeSla([], NOW_MS);
    expect(s.open).toBe(0);
    expect(s.overdue).toBe(0);
    expect(s.by_band.P1).toEqual({ open: 0, overdue: 0 });
  });
});
