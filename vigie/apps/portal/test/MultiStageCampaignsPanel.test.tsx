import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MultiStageCampaignsPanel } from '@/components/MultiStageCampaignsPanel';
import type { AttackBreadth } from '@/lib/types';

const THREE = 3;

const CAMPAIGN = {
  entity: '203.0.113.5',
  techniques: ['T1021', 'T1068', 'T1078'],
  stageCount: THREE,
  count: THREE,
  multiStage: true,
  first_seen: '2027-01-01T00:00:00Z',
  last_seen: '2027-01-02T00:00:00Z',
  span_days: 1,
};

describe('MultiStageCampaignsPanel', () => {
  it('rend une campagne multi-techniques avec son entité et ses techniques', () => {
    const breadth: AttackBreadth = { count: 1, campaigns: [CAMPAIGN] };
    render(<MultiStageCampaignsPanel breadth={breadth} />);
    expect(screen.getByLabelText('Campagnes multi-techniques par entité')).toBeTruthy();
    expect(screen.getByText('203.0.113.5')).toBeTruthy();
    const hasTechniques = (t: string): boolean => t.includes('T1078');
    expect(screen.getByText(hasTechniques)).toBeTruthy();
  });

  it('ne rend rien quand il n’y a aucune campagne (pas de bruit)', () => {
    const { container } = render(<MultiStageCampaignsPanel breadth={{ count: 0, campaigns: [] }} />);
    expect(container.firstChild).toBeNull();
  });
});
