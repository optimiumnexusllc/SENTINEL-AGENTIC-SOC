import { priorityScore, SLA_DAYS } from '../src/content/priority';

// Mêmes vecteurs que le test Python (packages/content/tests/test_priority_score.py).
const EXPECTED_MAX = 100;
const EXPECTED_MIN = 7; // 0.2*0.25 + 0.2*0.1 = 0.07 -> 7
const BANDS = ['P1', 'P2', 'P3', 'P4'];
const CVSS_MAX = 10;
const EPSS_HIGH = 0.99;
const EPSS_MID = 0.5;
const DAYS_P1 = 2;
const DAYS_P2 = 7;
const DAYS_P3 = 30;
const DAYS_P4 = 90;

describe('priorityScore (port TS du modèle §7)', () => {
  it('maximum -> 100 / P1', () => {
    const r = priorityScore({ cvss: CVSS_MAX, epss: EPSS_HIGH, kev: true, criticality: 'vitale', exposure: 'internet' });
    expect(r.score).toBe(EXPECTED_MAX);
    expect(r.band).toBe('P1');
  });

  it('minimum -> 7 / P4', () => {
    const r = priorityScore({ cvss: 0, epss: 0, criticality: 'faible', exposure: 'local' });
    expect(r.score).toBe(EXPECTED_MIN);
    expect(r.band).toBe('P4');
  });

  it('dépassement KEV + Internet -> P1 même à score faible', () => {
    expect(priorityScore({ cvss: 1, epss: 0, kev: true, exposure: 'internet' }).band).toBe('P1');
  });

  it('composant inactif -> descend d’une bande', () => {
    const base = priorityScore({ cvss: CVSS_MAX, epss: EPSS_MID, criticality: 'haute', exposure: 'interne-etendu' });
    const dropped = priorityScore({ cvss: CVSS_MAX, epss: EPSS_MID, criticality: 'haute', exposure: 'interne-etendu', componentActive: false });
    expect(BANDS.indexOf(dropped.band)).toBe(Math.min(BANDS.indexOf(base.band) + 1, BANDS.length - 1));
  });

  it('entrées hostiles -> jamais de crash', () => {
    const r = priorityScore({ cvss: Number.NaN, epss: Number.POSITIVE_INFINITY });
    expect(Number.isInteger(r.score)).toBe(true);
    expect(BANDS).toContain(r.band);
  });

  it('table SLA conforme au dossier', () => {
    expect(SLA_DAYS).toEqual({ P1: DAYS_P1, P2: DAYS_P2, P3: DAYS_P3, P4: DAYS_P4 });
  });
});
