import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PostureTile } from '@/components/PostureTile';
import type { Scorecard, ScoreTrend, ReportSnapshotMeta, NetworkPosture } from '@/lib/types';

const SCORE = 82;
const CURRENT = 82;
const PREVIOUS = 74;
const DELTA = 8;
const SNAP_A = 82;
const SNAP_B = 74;
const MIN_LINKS = 2;

const SCORECARD: Scorecard = {
  at: '2026-12-29T00:00:00Z',
  grade: 'B',
  score: SCORE,
  incidents: { mtta_minutes: null, mttr_minutes: null, ack_overdue: 0, resolution_overdue: 0, unassigned_open: 0 },
  vulnerabilities: { mttr_minutes: null, open: 0, sla_overdue: 0, unassigned_open: 0 },
  findings: [],
};

function snap(period: string, score: number): ReportSnapshotMeta {
  return { period, generated_at: `${period}-01T04:33:00Z`, grade: 'B', score, digest: 'sha256:x' };
}

const TREND_UP: ScoreTrend = {
  direction: 'up',
  current_score: CURRENT,
  previous_score: PREVIOUS,
  delta: DELTA,
  previous_period: '2026-11',
};

describe('PostureTile', () => {
  it('regroupe note, tendance et sparkline navigable en un bloc', () => {
    render(
      <PostureTile
        scorecard={SCORECARD}
        trend={TREND_UP}
        snapshots={[snap('2026-12', SNAP_A), snap('2026-11', SNAP_B)]}
      />,
    );
    const tile = screen.getByRole('region', { name: 'Posture de sécurité' });
    expect(within(tile).getByText('Note B')).toBeInTheDocument();
    expect(within(tile).getByText('en hausse')).toBeInTheDocument(); // tendance
    // Sparkline navigable : un lien par instantané mesuré.
    expect(within(tile).getAllByRole('link').length).toBeGreaterThanOrEqual(MIN_LINKS);
  });

  it('omet la tendance quand il n’y a pas de référence (direction none)', () => {
    const none: ScoreTrend = { direction: 'none', current_score: CURRENT, previous_score: null, delta: null, previous_period: null };
    render(<PostureTile scorecard={SCORECARD} trend={none} snapshots={[]} />);
    expect(screen.queryByText('pas de référence')).toBeNull();
  });

  it('remonte la posture réseau quand la plateforme la fournit (surface ouverte)', () => {
    const network: NetworkPosture = { admin_surface: 'open', admin_cidr: null };
    render(<PostureTile scorecard={SCORECARD} trend={null} snapshots={[]} network={network} />);
    const region = screen.getByRole('region', { name: 'Posture de sécurité' });
    expect(within(region).getByText('Surface admin ouverte à tous')).toBeInTheDocument();
  });

  it('omet la posture réseau quand elle n’est pas remontée', () => {
    render(<PostureTile scorecard={SCORECARD} trend={null} snapshots={[]} />);
    expect(screen.queryByLabelText('Posture réseau')).toBeNull();
  });
});
