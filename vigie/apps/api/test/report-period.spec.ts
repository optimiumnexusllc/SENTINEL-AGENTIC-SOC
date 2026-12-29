import { previousMonthPeriod } from '../src/dashboard/report';

describe('previousMonthPeriod', () => {
  it('rend le mois précédent au format YYYY-MM (UTC)', () => {
    expect(previousMonthPeriod(Date.parse('2026-12-29T10:00:00Z'))).toBe('2026-11');
    expect(previousMonthPeriod(Date.parse('2026-03-15T00:00:00Z'))).toBe('2026-02');
  });

  it('passe correctement à l’année précédente en janvier', () => {
    expect(previousMonthPeriod(Date.parse('2027-01-01T00:00:00Z'))).toBe('2026-12');
  });

  it('zéro-pad le mois à deux chiffres', () => {
    expect(previousMonthPeriod(Date.parse('2026-10-05T00:00:00Z'))).toBe('2026-09');
    expect(previousMonthPeriod(Date.parse('2026-02-10T00:00:00Z'))).toBe('2026-01');
  });
});
