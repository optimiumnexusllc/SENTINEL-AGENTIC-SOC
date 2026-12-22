import { describe, expect, it } from 'vitest';
import { formatCents, formatDate } from '@/lib/format';

const CENTS = 11550;

describe('formatDate', () => {
  it('rend une date ISO lisible', () => {
    expect(formatDate('2026-12-16T03:40:00Z')).toContain('2026');
  });

  it('rend un tiret pour null ou invalide', () => {
    expect(formatDate(null)).toBe('—');
    expect(formatDate('pas-une-date')).toBe('—');
  });
});

describe('formatCents', () => {
  it('convertit les centimes entiers en devise (unités et centimes)', () => {
    const out = formatCents(CENTS, 'EUR');
    expect(out).toContain('115');
    expect(out).toContain('50');
  });
});
