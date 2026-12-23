import { describe, expect, it } from 'vitest';
import { computeArchivalHealth } from '@/lib/archival';
import type { PlatformComplianceOverview, TenantComplianceRow } from '@/lib/types';

const row = (over: Partial<TenantComplianceRow>): TenantComplianceRow => ({
  id: 'x',
  slug: 'x',
  name: 'X',
  declared: false,
  applicable_regimes: 0,
  overdue: null,
  due_soon: null,
  deadlines_available: false,
  last_issued_at: null,
  last_signed: null,
  last_timestamped: null,
  last_archived: null,
  ...over,
});

const TENANTS = 4;
const ISSUED = 3;
const ARCHIVED = 2;
const PCT_TWO_THIRDS = 67; // round(2/3*100)

const overview = (totals: Partial<PlatformComplianceOverview['totals']>, tenants: TenantComplianceRow[]): PlatformComplianceOverview => ({
  generated_at: '2026-06-01T10:00:00Z',
  tenants,
  totals: { tenants: TENANTS, declared: 0, overdue: 0, due_soon: 0, issued: 0, archived: 0, ...totals },
});

describe('computeArchivalHealth', () => {
  it('signale (warn) quand des relevés émis ne sont pas archivés', () => {
    const o = overview({ issued: ISSUED, archived: ARCHIVED }, [
      row({ slug: 'a', last_issued_at: '2026-05-01T08:00:00Z', last_archived: true }),
      row({ slug: 'b', last_issued_at: '2026-05-03T08:00:00Z', last_archived: false }),
    ]);
    const h = computeArchivalHealth(o);
    expect(h.unarchived).toBe(ISSUED - ARCHIVED);
    expect(h.archivedPct).toBe(PCT_TWO_THIRDS);
    expect(h.neverIssued).toBe(TENANTS - ISSUED);
    expect(h.status).toBe('warn');
    expect(h.lastIssuedAt).toBe('2026-05-03T08:00:00Z'); // la plus récente
  });

  it('est ok quand tout relevé émis est archivé', () => {
    const o = overview({ issued: ARCHIVED, archived: ARCHIVED }, [row({ last_issued_at: '2026-05-01T08:00:00Z', last_archived: true })]);
    const h = computeArchivalHealth(o);
    expect(h.unarchived).toBe(0);
    expect(h.status).toBe('ok');
  });

  it('est « none » quand aucun relevé n’a été émis', () => {
    const o = overview({ issued: 0, archived: 0 }, [row({})]);
    const h = computeArchivalHealth(o);
    expect(h.status).toBe('none');
    expect(h.archivedPct).toBe(0);
    expect(h.lastIssuedAt).toBeNull();
  });
});
