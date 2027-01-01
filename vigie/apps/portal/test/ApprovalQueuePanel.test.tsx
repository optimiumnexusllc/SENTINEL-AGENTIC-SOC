import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ApprovalQueuePanel } from '@/components/ApprovalQueuePanel';
import type { PendingApprovals, PendingApproval, ApprovalSla } from '@/lib/types';

const WHEN = '2027-01-01T10:00:00Z';
const THRESHOLD = 24;
const AGE_OLD = 30;
const AGE_YOUNG = 2;

const noop = vi.fn(async () => undefined);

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
    ageHours: AGE_YOUNG,
    ...over,
  };
}

function view(items: PendingApproval[], sla: Partial<ApprovalSla> = {}): PendingApprovals {
  const highRisk = items.filter((i) => i.risk === 'high').length;
  const lowRisk = items.filter((i) => i.risk === 'low').length;
  return {
    items,
    summary: { total: items.length, highRisk, lowRisk, byPlaybook: [] },
    sla: { pending: items.length, oldestAgeHours: AGE_YOUNG, breaching: 0, thresholdHours: THRESHOLD, ...sla },
  };
}

function panel(items: PendingApproval[], canDecide: boolean, sla: Partial<ApprovalSla> = {}): ReturnType<typeof render> {
  return render(
    <ApprovalQueuePanel
      approvals={view(items, sla)}
      canDecide={canDecide}
      approveAction={noop}
      rejectAction={noop}
    />,
  );
}

describe('ApprovalQueuePanel', () => {
  it('rend l’âge de chaque action et le risque en toutes lettres', () => {
    panel([approval({})], false);
    expect(screen.getByText('isolate_host')).toBeTruthy();
    expect(screen.getByText('risque élevé')).toBeTruthy();
    const hasAge = (text: string): boolean => text.includes('en attente depuis 2 h');
    expect(screen.getByText(hasAge)).toBeTruthy();
  });

  it('marque « hors délai » une action au-delà du seuil', () => {
    panel([approval({ ageHours: AGE_OLD })], false, { oldestAgeHours: AGE_OLD, breaching: 1 });
    expect(screen.getByText('hors délai')).toBeTruthy();
    const hasThreshold = (text: string): boolean => text.includes('au-delà de 24 h');
    expect(screen.getByText(hasThreshold)).toBeTruthy();
  });

  it('offre approuver/rejeter au rôle responder', () => {
    panel([approval({})], true);
    expect(screen.getByText('Décider…')).toBeTruthy();
    expect(screen.getByText('Approuver isolate_host')).toBeTruthy();
    expect(screen.getByText('Rejeter')).toBeTruthy();
  });

  it('reste en lecture seule sans le rôle (aucun bouton trompeur)', () => {
    panel([approval({})], false);
    expect(screen.queryByText('Décider…')).toBeNull();
    const hasReadonly = (text: string): boolean => text.includes('Lecture seule');
    expect(screen.getByText(hasReadonly)).toBeTruthy();
  });

  it('file vide -> confirmation explicite, pas de masquage', () => {
    panel([], true);
    expect(screen.getByText('Aucune action à effet en attente d’approbation.')).toBeTruthy();
  });
});
