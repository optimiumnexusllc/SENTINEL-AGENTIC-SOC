import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ApprovalQueuePanel } from '@/components/ApprovalQueuePanel';
import type { PendingApprovals, PendingApproval } from '@/lib/types';

const WHEN = '2027-01-01T10:00:00Z';

function approval(over: Partial<PendingApproval>): PendingApproval {
  return {
    actionId: 'a1',
    runId: 'r1',
    playbookId: 'pb-ransomware',
    runTitle: 'Rancongiciel',
    findingKind: 'incident',
    findingRef: 'INC-1',
    actionKind: 'isolate_host',
    description: 'Isoler',
    risk: 'high',
    createdAt: WHEN,
    ...over,
  };
}

function view(items: PendingApproval[]): PendingApprovals {
  const highRisk = items.filter((i) => i.risk === 'high').length;
  const lowRisk = items.filter((i) => i.risk === 'low').length;
  return { items, summary: { total: items.length, highRisk, lowRisk, byPlaybook: [] } };
}

describe('ApprovalQueuePanel', () => {
  it('rend les actions en attente avec leur risque en toutes lettres', () => {
    render(<ApprovalQueuePanel approvals={view([approval({})])} />);
    expect(screen.getByText('isolate_host')).toBeTruthy();
    expect(screen.getByText('risque élevé')).toBeTruthy();
    expect(screen.getByLabelText('File d’approbation 4-eyes')).toBeTruthy();
  });

  it('file vide -> confirmation explicite, pas de masquage', () => {
    render(<ApprovalQueuePanel approvals={view([])} />);
    expect(screen.getByText('Aucune action à effet en attente d’approbation.')).toBeTruthy();
  });
});
