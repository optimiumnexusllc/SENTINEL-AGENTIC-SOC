import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ScoreSparkline } from '@/components/ScoreSparkline';
import type { ReportSnapshotMeta } from '@/lib/types';

const SNAP_A = 91;
const SNAP_B = 84;
const EXPECTED_LINKS = 2;

function snap(period: string, score: number | null): ReportSnapshotMeta {
  return { period, generated_at: `${period}-01T04:33:00.000Z`, grade: 'A', score, digest: 'sha256:x' };
}

describe('ScoreSparkline', () => {
  it('rend un lien de navigation par instantané mesuré, vers le rapport figé de la période', () => {
    render(<ScoreSparkline snapshots={[snap('2026-11', SNAP_A), snap('2026-10', SNAP_B)]} />);
    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(EXPECTED_LINKS);
    // Serie ancien -> recent : 2026-10 puis 2026-11, chacun vers son rapport fige.
    expect(links[0]?.getAttribute('href')).toBe('/reports/2026-10');
    expect(links[1]?.getAttribute('href')).toBe('/reports/2026-11');
    // La note est donnee en texte (accessibilite : jamais la couleur/position seule).
    expect(links[1]?.getAttribute('aria-label')).toContain('note 91');
  });

  it('ne rend rien avec moins de deux points mesurés', () => {
    const { container } = render(<ScoreSparkline snapshots={[snap('2026-11', SNAP_A), snap('2026-10', null)]} />);
    expect(container.firstChild).toBeNull();
  });
});
