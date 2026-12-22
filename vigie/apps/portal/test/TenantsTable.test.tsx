import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { TenantsTable } from '@/components/TenantsTable';
import type { TenantSummary } from '@/lib/types';

const ROWS: TenantSummary[] = [
  { id: '11111111-1111-4111-8111-111111111111', slug: 'acme', name: 'Acme Corp' },
  { id: '22222222-2222-4222-8222-222222222222', slug: 'globex', name: 'Globex' },
];

describe('TenantsTable', () => {
  it('liste les tenants provisionnés avec leur claim', () => {
    render(<TenantsTable items={ROWS} />);
    const table = screen.getByRole('table', { name: 'Tenants provisionnés' });
    expect(within(table).getByText('acme')).toBeInTheDocument();
    expect(within(table).getByText('Acme Corp')).toBeInTheDocument();
    expect(within(table).getByText('11111111-1111-4111-8111-111111111111')).toBeInTheDocument();
  });

  it('annonce l’état vide', () => {
    render(<TenantsTable items={[]} />);
    expect(screen.getByRole('status')).toHaveTextContent('Aucun tenant');
  });
});
