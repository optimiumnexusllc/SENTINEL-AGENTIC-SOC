import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TrendBadge } from '@/components/TrendBadge';
import type { ScoreTrend } from '@/lib/types';

const CUR = 84;
const PREV = 73;
const UP_DELTA = 11;
const DOWN_CUR = 70;
const DOWN_PREV = 84;
const DOWN_DELTA = -14;

const UP: ScoreTrend = { current_score: CUR, previous_score: PREV, previous_period: '2026-11', delta: UP_DELTA, direction: 'up' };

describe('TrendBadge', () => {
  it('annonce une hausse avec l’écart et la référence, sens porté par le texte', () => {
    render(<TrendBadge trend={UP} />);
    expect(screen.getByText('en hausse')).toBeInTheDocument();
    const badge = screen.getByText((c) => c.includes('+11 pts') && c.includes('2026-11'));
    expect(badge).toBeInTheDocument();
    expect(screen.getByLabelText((l) => l.includes('en hausse'))).toBeInTheDocument();
  });

  it('annonce une baisse', () => {
    const down: ScoreTrend = { current_score: DOWN_CUR, previous_score: DOWN_PREV, previous_period: '2026-11', delta: DOWN_DELTA, direction: 'down' };
    render(<TrendBadge trend={down} />);
    expect(screen.getByText('en baisse')).toBeInTheDocument();
  });
});
