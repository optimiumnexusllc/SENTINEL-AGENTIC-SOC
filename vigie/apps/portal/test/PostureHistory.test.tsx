import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { PostureHistory } from '@/components/PostureHistory';
import type { NetworkPostureEvent } from '@/lib/types';

const TWO = 2;

const events: NetworkPostureEvent[] = [
  { admin_surface: 'open', admin_cidr: null, recorded_at: '2026-12-31T10:00:00.000Z' },
  { admin_surface: 'restricted', admin_cidr: '203.0.113.0/24', recorded_at: '2026-12-30T09:00:00.000Z' },
];

describe('PostureHistory', () => {
  it('liste les changements avec le sens porté par le texte', () => {
    render(<PostureHistory events={events} />);
    const region = screen.getByRole('region', { name: 'Historique de posture réseau' });
    expect(within(region).getAllByRole('listitem')).toHaveLength(TWO);
    expect(within(region).getByText('Ouverte à tous')).toBeInTheDocument();
    // le libellé restreint inclut la plage (ex. "Restreinte (203.0.113.0/24)")
    const hasRange = (content: string): boolean => content.includes('Restreinte') && content.includes('203.0.113.0/24');
    expect(within(region).getByText((content) => hasRange(content))).toBeInTheDocument();
  });

  it('n’affiche rien quand l’historique est vide', () => {
    const { container } = render(<PostureHistory events={[]} />);
    expect(container.firstChild).toBeNull();
  });
});
