import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ScorecardBadge } from '@/components/ScorecardBadge';
import type { Scorecard } from '@/lib/types';

const MTTA = 20;
const MTTR = 120;
const VULN_MTTR = 480;
const SCORE_B = 81;
const OPEN = 3;
const OVERDUE = 2;

const BASE: Scorecard = {
  at: '2026-06-01T12:00:00.000Z',
  grade: 'B',
  score: SCORE_B,
  incidents: { mtta_minutes: MTTA, mttr_minutes: MTTR, ack_overdue: OVERDUE, resolution_overdue: 1, unassigned_open: 0 },
  vulnerabilities: { mttr_minutes: VULN_MTTR, open: OPEN, sla_overdue: 1, unassigned_open: 0 },
  findings: ['2 incident(s) non acquitté(s) dans les délais'],
};

describe('ScorecardBadge', () => {
  it('affiche la note, le score, les KPI et les constats', () => {
    render(<ScorecardBadge scorecard={BASE} />);
    expect(screen.getByText((c) => c.includes('Note B'))).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes('81/100'))).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes('MTTA 20 min') && c.includes('MTTR 120 min'))).toBeInTheDocument();
    expect(screen.getByText((c) => c.includes('non acquitté'))).toBeInTheDocument();
  });

  it('affiche un tiret quand un MTTR est null (pas de mesure)', () => {
    const noMttr: Scorecard = {
      ...BASE,
      grade: 'A',
      vulnerabilities: { ...BASE.vulnerabilities, mttr_minutes: null },
    };
    render(<ScorecardBadge scorecard={noMttr} />);
    expect(screen.getByText((c) => c.includes('MTTR —'))).toBeInTheDocument();
  });
});
