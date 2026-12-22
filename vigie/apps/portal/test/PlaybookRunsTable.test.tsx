import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PlaybookRunsTable } from '@/components/PlaybookRunsTable';
import { DecisionBadge } from '@/components/DecisionBadge';
import type { PlaybookRun } from '@/lib/types';

const RUNS: PlaybookRun[] = [
  { id: 'r1', playbook_id: 'pb-ransomware', title: 'Réponse rançongiciel', finding_kind: 'incident', finding_ref: 'WZ-1', created_at: '2026-12-20T03:40:00Z' },
];

describe('PlaybookRunsTable', () => {
  it('liste les runs avec lien vers le détail', () => {
    render(<PlaybookRunsTable items={RUNS} />);
    const table = screen.getByRole('table', { name: 'Exécutions de playbook' });
    expect(within(table).getByText('Réponse rançongiciel')).toBeInTheDocument();
    expect(within(table).getByRole('link', { name: 'Voir les actions' })).toHaveAttribute('href', '/playbooks/r1');
  });

  it('annonce l’état vide', () => {
    render(<PlaybookRunsTable items={[]} />);
    expect(screen.getByRole('status')).toHaveTextContent('Aucune exécution');
  });
});

describe('DecisionBadge', () => {
  it('rend le libellé et le tone de la décision', () => {
    const { container } = render(<DecisionBadge decision="needs_approval" />);
    expect(screen.getByText('À approuver')).toBeInTheDocument();
    expect(container.querySelector('.badge')?.getAttribute('data-tone')).toBe('warning');
  });
});
