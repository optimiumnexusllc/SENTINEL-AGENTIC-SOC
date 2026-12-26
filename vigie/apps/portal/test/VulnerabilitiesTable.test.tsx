import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { VulnerabilitiesTable } from '@/components/VulnerabilitiesTable';
import type { Vulnerability } from '@/lib/types';

// La table importe une server action ('use server') : on la neutralise pour le rendu.
vi.mock('@/app/vulnerabilities/actions', () => ({ acceptAction: vi.fn() }));

const SCORE_HIGH = 90;
const SCORE_LOW = 10;
const CVSS_HIGH = 9.1;
const COLUMN_COUNT = 6;
const COLUMN_COUNT_WITH_ACCEPT = 7;

const ROWS: Vulnerability[] = [
  { id: '1', cve: 'CVE-2026-1', component: 'openssl', band: 'P1', score: SCORE_HIGH, cvss: CVSS_HIGH, state: 'open', kev: true, sla_due: '2026-12-20T00:00:00Z' },
  { id: '2', cve: null, component: null, band: 'P4', score: SCORE_LOW, cvss: null, state: 'triage', kev: false, sla_due: null },
];

describe('VulnerabilitiesTable', () => {
  it('rend une table sémantique avec caption et en-têtes de colonne', () => {
    render(<VulnerabilitiesTable items={ROWS} />);
    const table = screen.getByRole('table', { name: 'Vulnérabilités priorisées' });
    expect(within(table).getAllByRole('columnheader')).toHaveLength(COLUMN_COUNT);
    expect(within(table).getByText('CVE-2026-1')).toBeInTheDocument();
    expect(within(table).getByText('P1 · Critique')).toBeInTheDocument();
  });

  it('affiche le badge KEV pour une vulnérabilité activement exploitée', () => {
    render(<VulnerabilitiesTable items={ROWS} />);
    const kev = screen.getByText('KEV');
    expect(kev).toBeInTheDocument();
    expect(kev.getAttribute('data-tone')).toBe('danger');
    // Une seule ligne est KEV.
    expect(screen.getAllByText('KEV')).toHaveLength(1);
  });

  it('remplace les champs manquants par un tiret et annonce l’état vide', () => {
    render(<VulnerabilitiesTable items={ROWS} />);
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(1);
    render(<VulnerabilitiesTable items={[]} />);
    expect(screen.getByRole('status')).toHaveTextContent('Aucune vulnérabilité');
  });

  it('n’expose pas la colonne d’acceptation sans le droit (canAccept=false)', () => {
    render(<VulnerabilitiesTable items={ROWS} />);
    const table = screen.getByRole('table');
    expect(within(table).getAllByRole('columnheader')).toHaveLength(COLUMN_COUNT);
    expect(screen.queryByText('Accepter le risque')).not.toBeInTheDocument();
  });

  it('offre le formulaire d’acceptation aux responders, seulement sur un état ouvert', () => {
    render(<VulnerabilitiesTable items={ROWS} canAccept />);
    const table = screen.getByRole('table');
    expect(within(table).getAllByRole('columnheader')).toHaveLength(COLUMN_COUNT_WITH_ACCEPT);
    // La 1re ligne est 'open' -> formulaire présent ; la 2e 'triage' -> pas de formulaire.
    expect(screen.getAllByText('Accepter le risque')).toHaveLength(1);
    expect(screen.getByRole('button', { name: 'Accepter (borné)' })).toBeInTheDocument();
  });
});
