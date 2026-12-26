import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { WorklistPanel } from '@/components/WorklistPanel';
import type { Worklist } from '@/lib/types';

const SECONDS_PER_DAY = 86400;
const SECONDS_PER_HOUR = 3600;
const DAYS = 2;
const HOURS = 5;
const TWO_DAYS = DAYS * SECONDS_PER_DAY;
const FIVE_HOURS = HOURS * SECONDS_PER_HOUR;

const WORK: Worklist = {
  at: '2026-06-01T12:00:00.000Z',
  vulnerabilities: [
    { id: 'v1', cve: 'CVE-2026-1234', band: 'P1', sla_due: '2026-05-30T00:00:00.000Z', overdue_seconds: TWO_DAYS },
  ],
  incidents: [
    { id: 'i1', ref: 'WZ-42', severity: 'S1', ack_due: '2026-06-01T07:00:00.000Z', overdue_seconds: FIVE_HOURS },
  ],
};

describe('WorklistPanel', () => {
  it('liste les éléments en dépassement avec un retard lisible et des liens', () => {
    render(<WorklistPanel worklist={WORK} />);
    const vuln = screen.getByText((c) => c.includes('CVE-2026-1234') && c.includes('2 j'));
    expect(vuln.closest('a')).toHaveAttribute('href', '/vulnerabilities');
    const inc = screen.getByText((c) => c.includes('WZ-42') && c.includes('5 h'));
    expect(inc.closest('a')).toHaveAttribute('href', '/incidents');
  });

  it('affiche un état « rien en dépassement » quand les listes sont vides', () => {
    render(<WorklistPanel worklist={{ at: WORK.at, vulnerabilities: [], incidents: [] }} />);
    const msg = screen.getByText((c) => c.includes('Rien en dépassement'));
    expect(msg).toBeInTheDocument();
  });
});
