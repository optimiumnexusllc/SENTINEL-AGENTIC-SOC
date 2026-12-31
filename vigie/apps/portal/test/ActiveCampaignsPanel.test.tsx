import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ActiveCampaignsPanel } from '@/components/ActiveCampaignsPanel';
import type { AttackPersistence } from '@/lib/types';

const SPAN_DAYS = 2;
const DETECTION_COUNT = 4;
const EMPTY: AttackPersistence = { count: 0, chains: [] };
const ACTIVE: AttackPersistence = {
  count: 1,
  chains: [
    {
      technique: 'T1110',
      first_seen: '2026-06-12T12:00:00.000Z',
      last_seen: '2026-06-15T10:00:00.000Z',
      span_days: SPAN_DAYS,
      count: DETECTION_COUNT,
    },
  ],
};

describe('ActiveCampaignsPanel', () => {
  it('affiche chaque campagne persistante avec technique, durée et nombre de détections', () => {
    render(<ActiveCampaignsPanel persistence={ACTIVE} />);
    const region = screen.getByRole('region', { name: 'Campagnes d’attaque actives' });
    expect(within(region).getByRole('heading')).toHaveTextContent('1');
    expect(within(region).getByText('T1110')).toBeInTheDocument();
    const detail = within(region).getByText((c) => c.includes('2 j') && c.includes('4 détection(s)'));
    expect(detail).toBeInTheDocument();
  });

  it('état vide explicite et rassurant quand aucune campagne n’est active', () => {
    render(<ActiveCampaignsPanel persistence={EMPTY} />);
    const region = screen.getByRole('region', { name: 'Campagnes d’attaque actives' });
    expect(within(region).getByText('Aucune campagne d’attaque persistante active.')).toBeInTheDocument();
    expect(within(region).queryByRole('listitem')).toBeNull();
  });
});
