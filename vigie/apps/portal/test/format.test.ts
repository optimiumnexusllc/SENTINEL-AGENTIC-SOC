import { describe, expect, it } from 'vitest';
import { formatDate } from '@/lib/format';

describe('formatDate', () => {
  it('rend une date ISO lisible', () => {
    expect(formatDate('2026-12-16T03:40:00Z')).toContain('2026');
  });

  it('rend un tiret pour null ou invalide', () => {
    expect(formatDate(null)).toBe('—');
    expect(formatDate('pas-une-date')).toBe('—');
  });
});
