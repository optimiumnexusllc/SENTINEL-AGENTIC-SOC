import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ArchivalHealth } from '@/components/ArchivalHealth';
import type { PlatformComplianceOverview, TenantComplianceRow } from '@/lib/types';

const ISSUED = 3;
const ARCHIVED = 2;
const TENANTS = 4;

const row = (slug: string, issuedAt: string | null, archived: boolean | null): TenantComplianceRow => ({
  id: slug,
  slug,
  name: slug,
  declared: true,
  applicable_regimes: 0,
  overdue: null,
  due_soon: null,
  deadlines_available: false,
  last_issued_at: issuedAt,
  last_signed: issuedAt === null ? null : true,
  last_timestamped: issuedAt === null ? null : false,
  last_archived: archived,
});

const DATA: PlatformComplianceOverview = {
  generated_at: '2026-06-01T10:00:00Z',
  totals: { tenants: TENANTS, declared: TENANTS, overdue: 0, due_soon: 0, issued: ISSUED, archived: ARCHIVED },
  tenants: [row('a', '2026-05-01T08:00:00Z', true), row('b', '2026-05-03T08:00:00Z', false)],
};

describe('ArchivalHealth', () => {
  it('affiche la bannière d’alerte et le nombre de non-archivés', () => {
    render(<ArchivalHealth data={DATA} />);
    const status = screen.getByRole('status');
    expect(status).toHaveTextContent('ne sont pas archivés');
    expect(status).toHaveTextContent('1'); // unarchived = issued - archived
  });

  it('expose une jauge archived/issued accessible', () => {
    render(<ArchivalHealth data={DATA} />);
    const meter = screen.getByLabelText('relevés archivés sur émis');
    expect(meter).toHaveAttribute('value', String(ARCHIVED));
    expect(meter).toHaveAttribute('max', String(ISSUED));
  });
});
