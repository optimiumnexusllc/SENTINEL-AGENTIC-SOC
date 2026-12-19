import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { VulnerabilitiesTable } from '@/components/VulnerabilitiesTable';
import type { Vulnerability } from '@/lib/types';

const SCORE_HIGH = 90;
const SCORE_LOW = 10;
const COLUMN_COUNT = 5;

const ROWS: Vulnerability[] = [
  { id: '1', cve: 'CVE-2026-1', component: 'openssl', band: 'P1', priority_score: SCORE_HIGH, sla_due: '2026-12-20T00:00:00Z', status: 'open' },
  { id: '2', cve: null, component: null, band: 'P4', priority_score: SCORE_LOW, sla_due: null, status: 'triage' },
];

describe('VulnerabilitiesTable', () => {
  it('rend une table sémantique avec caption et en-têtes de colonne', () => {
    render(<VulnerabilitiesTable items={ROWS} />);
    const table = screen.getByRole('table', { name: 'Vulnérabilités priorisées' });
    expect(within(table).getAllByRole('columnheader')).toHaveLength(COLUMN_COUNT);
    expect(within(table).getByText('CVE-2026-1')).toBeInTheDocument();
    expect(within(table).getByText('P1 · Critique')).toBeInTheDocument();
  });

  it('remplace les champs manquants par un tiret', () => {
    render(<VulnerabilitiesTable items={ROWS} />);
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(1);
  });

  it('annonce l’état vide via role=status', () => {
    render(<VulnerabilitiesTable items={[]} />);
    expect(screen.getByRole('status')).toHaveTextContent('Aucune vulnérabilité');
  });
});
