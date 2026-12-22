import { describe, expect, it } from 'vitest';
import { currentPeriod, isValidPeriod, recentPeriods } from '@/lib/billing-period';

const FIXED = new Date('2026-03-15T12:00:00Z');
const SHOWN = 4;

describe('périodes de facturation', () => {
  it('rend la période courante (UTC) au format YYYY-MM', () => {
    expect(currentPeriod(FIXED)).toBe('2026-03');
  });

  it('valide le format (miroir API)', () => {
    expect(isValidPeriod('2026-06')).toBe(true);
    expect(isValidPeriod('2026-13')).toBe(false);
    expect(isValidPeriod('2026/06')).toBe(false);
    expect(isValidPeriod('26-6')).toBe(false);
  });

  it('liste les N derniers mois en passant les bornes d’année', () => {
    expect(recentPeriods(SHOWN, FIXED)).toEqual(['2026-03', '2026-02', '2026-01', '2025-12']);
  });
});
