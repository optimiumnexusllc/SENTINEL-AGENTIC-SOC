import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ReportHistoryPanel } from '@/components/ReportHistoryPanel';
import type { ReportSnapshotMeta } from '@/lib/types';

const SNAPS: ReportSnapshotMeta[] = [
  { period: '2026-11', generated_at: '2026-12-01T04:33:00.000Z', grade: 'A', score: 91, digest: 'sha256:aa11bb22cc' },
  { period: '2026-10', generated_at: '2026-11-01T04:33:00.000Z', grade: 'B', score: 84, digest: 'sha256:dd33ee44ff' },
];

describe('ReportHistoryPanel', () => {
  it('liste les périodes avec leur note et un lien vers le rapport figé', () => {
    render(<ReportHistoryPanel snapshots={SNAPS} />);
    expect(screen.getByText('2026-11')).toBeInTheDocument();
    const link = screen.getAllByText('Voir le rapport figé')[0];
    expect(link?.closest('a')).toHaveAttribute('href', '/reports/2026-11');
    // Le sceau (forme courte) est visible, l'intégralité en title.
    const seal = screen.getByText((c) => c.startsWith('sha256:aa11bb22cc'));
    expect(seal.closest('td')).toHaveAttribute('title', 'sha256:aa11bb22cc');
  });

  it('affiche un état vide sans instantané', () => {
    render(<ReportHistoryPanel snapshots={[]} />);
    expect(screen.getByText((c) => c.includes('Aucun instantané mensuel'))).toBeInTheDocument();
  });
});
