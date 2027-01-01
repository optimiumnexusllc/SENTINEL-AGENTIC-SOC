import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AuditTrailTable } from '@/components/AuditTrailTable';
import type { AuditEntry } from '@/lib/types';

const COLUMN_COUNT = 6;
const DETAIL_REPEAT = 200;
const LONG_DETAIL = { note: 'x'.repeat(DETAIL_REPEAT) };
const CAPTION = 'Piste d’audit (actions à effet, plus récentes en tête)';

const ROWS: AuditEntry[] = [
  { at: '2026-12-26T10:17:04Z', actor: 'u-a', action: 'risk_accept', target: 'vulnerability', detail: { id: 'v1', reason: 'planifié' } },
  { at: '2026-12-26T09:12:00Z', actor: 'u-a', action: 'vuln_recompute', target: 'vulnerability', detail: {} },
  { at: '2026-12-26T08:00:00Z', actor: 'u-a', action: 'soar_block_ip', target: 'incident', detail: LONG_DETAIL },
];

const hasReason = (c: string): boolean => c.includes('"reason":"planifié"');
const endsWithEllipsis = (c: string): boolean => c.endsWith('…');

describe('AuditTrailTable', () => {
  it('rend une table sémantique de la piste d’audit', () => {
    render(<AuditTrailTable items={ROWS} />);
    const table = screen.getByRole('table', { name: CAPTION });
    expect(within(table).getAllByRole('columnheader')).toHaveLength(COLUMN_COUNT);
    // Le code brut risk_accept est rendu lisible (libellé + catégorie) ; le code inconnu reste brut.
    expect(within(table).getByText('Risque accepté')).toBeInTheDocument();
    expect(within(table).getAllByText('Vulnérabilité').length).toBeGreaterThanOrEqual(1);
    expect(within(table).getByText('soar_block_ip')).toBeInTheDocument();
    expect(within(table).getByText(hasReason)).toBeInTheDocument();
  });

  it('remplace un détail vide par un tiret et tronque un détail trop long', () => {
    render(<AuditTrailTable items={ROWS} />);
    // Le détail {} -> tiret ; le détail long -> troncature avec ellipse finale.
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(endsWithEllipsis)).toBeInTheDocument();
  });

  it('annonce une piste vide', () => {
    render(<AuditTrailTable items={[]} />);
    expect(screen.getByRole('status')).toHaveTextContent('Aucune action enregistrée');
  });
});
