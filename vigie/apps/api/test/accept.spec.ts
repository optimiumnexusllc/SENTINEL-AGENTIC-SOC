import { parseAccept, acceptanceStatus, ACCEPT_MAX_HORIZON_SECONDS } from '../src/vulnerabilities/accept';
import { SLA_DUE_SOON_SECONDS } from '../src/vulnerabilities/sla';

const NOW_MS = Date.parse('2026-12-26T09:00:00.000Z');
const MS_PER_SECOND = 1000;
const DAY_SECONDS = 86400;
const DAYS_AHEAD = 30;
const THIRTY_DAYS = DAYS_AHEAD * DAY_SECONDS;
const BEYOND_HORIZON = ACCEPT_MAX_HORIZON_SECONDS + DAY_SECONDS;
const GOOD_REASON = 'correctif planifié au prochain cycle de maintenance';

function at(offsetSeconds: number): string {
  return new Date(NOW_MS + offsetSeconds * MS_PER_SECOND).toISOString();
}

describe('parseAccept', () => {
  it('accepte une justification et une échéance futures valides', () => {
    const r = parseAccept({ reason: GOOD_REASON, until: at(THIRTY_DAYS) }, NOW_MS);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.reason).toBe(GOOD_REASON);
      expect(r.until).toBe(at(THIRTY_DAYS));
    }
  });

  it('coupe les espaces de la justification', () => {
    const r = parseAccept({ reason: `  ${GOOD_REASON}  `, until: at(THIRTY_DAYS) }, NOW_MS);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.reason).toBe(GOOD_REASON);
  });

  it('rejette une justification trop courte', () => {
    const r = parseAccept({ reason: 'court', until: at(THIRTY_DAYS) }, NOW_MS);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('trop courte');
  });

  it('rejette une échéance dans le passé', () => {
    const r = parseAccept({ reason: GOOD_REASON, until: at(-THIRTY_DAYS) }, NOW_MS);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('futur');
  });

  it('rejette une échéance au-delà de l’horizon maximal', () => {
    const r = parseAccept({ reason: GOOD_REASON, until: at(BEYOND_HORIZON) }, NOW_MS);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toContain('horizon');
  });

  it('rejette un corps ou des champs manquants', () => {
    expect(parseAccept(null, NOW_MS).ok).toBe(false);
    expect(parseAccept({ until: at(THIRTY_DAYS) }, NOW_MS).ok).toBe(false);
    expect(parseAccept({ reason: GOOD_REASON }, NOW_MS).ok).toBe(false);
    expect(parseAccept({ reason: GOOD_REASON, until: 'pas-une-date' }, NOW_MS).ok).toBe(false);
  });
});

describe('acceptanceStatus', () => {
  const WITHIN = 3600; // 1 h dans la fenêtre
  const BEYOND = SLA_DUE_SOON_SECONDS + WITHIN;

  it('active quand l’échéance est lointaine', () => {
    expect(acceptanceStatus(at(BEYOND), NOW_MS)).toBe('active');
  });

  it('expiring_soon dans la fenêtre de 72 h (borne inclusive)', () => {
    expect(acceptanceStatus(at(WITHIN), NOW_MS)).toBe('expiring_soon');
    expect(acceptanceStatus(at(SLA_DUE_SOON_SECONDS), NOW_MS)).toBe('expiring_soon');
  });

  it('expired quand l’échéance est passée', () => {
    expect(acceptanceStatus(at(-WITHIN), NOW_MS)).toBe('expired');
  });
});
