import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ScoreSparkline } from '@/components/ScoreSparkline';
import type { ReportSnapshotMeta } from '@/lib/types';

const SNAP_A = 91;
const SNAP_B = 84;

function snap(period: string, score: number | null): ReportSnapshotMeta {
  return { period, generated_at: `${period}-01T04:33:00.000Z`, grade: 'A', score, digest: 'sha256:x' };
}

describe('ScoreSparkline', () => {
  it('rend une courbe avec une alternative textuelle accessible (série en aria-label)', () => {
    render(<ScoreSparkline snapshots={[snap('2026-11', SNAP_A), snap('2026-10', SNAP_B)]} />);
    const img = screen.getByRole('img');
    // La série ancienne->récente apparaît dans le libellé accessible.
    expect(img.getAttribute('aria-label')).toContain('2026-10 : 84');
    expect(img.getAttribute('aria-label')).toContain('2026-11 : 91');
  });

  it('ne rend rien avec moins de deux points mesurés', () => {
    const { container } = render(<ScoreSparkline snapshots={[snap('2026-11', SNAP_A), snap('2026-10', null)]} />);
    expect(container.firstChild).toBeNull();
  });
});
