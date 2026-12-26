import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AcceptedRegisterTable } from '@/components/AcceptedRegisterTable';
import type { AcceptedEntry } from '@/lib/types';

const COLUMN_COUNT = 6;

const ROWS: AcceptedEntry[] = [
  { id: '1', cve: 'CVE-2026-1', component: 'openssl', accepted_reason: 'correctif planifié', accepted_by: 'u-a', accepted_at: '2026-12-20T00:00:00Z', accepted_until: '2027-03-01T00:00:00Z', status: 'active' },
  { id: '2', cve: 'CVE-2025-9', component: null, accepted_reason: 'risque résiduel accepté', accepted_by: 'u-b', accepted_at: null, accepted_until: '2026-12-20T00:00:00Z', status: 'expired' },
];

describe('AcceptedRegisterTable', () => {
  it('rend une table sémantique du registre', () => {
    render(<AcceptedRegisterTable items={ROWS} />);
    const table = screen.getByRole('table', { name: 'Acceptations de risque en cours' });
    expect(within(table).getAllByRole('columnheader')).toHaveLength(COLUMN_COUNT);
    expect(within(table).getByText('CVE-2026-1')).toBeInTheDocument();
    expect(within(table).getByText('correctif planifié')).toBeInTheDocument();
  });

  it('porte le statut par le texte (a11y), pas la couleur seule', () => {
    render(<AcceptedRegisterTable items={ROWS} />);
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByText('Expirée (ré-entrée SLA)')).toBeInTheDocument();
  });

  it('annonce un registre vide', () => {
    render(<AcceptedRegisterTable items={[]} />);
    expect(screen.getByRole('status')).toHaveTextContent('Aucune acceptation de risque');
  });
});
