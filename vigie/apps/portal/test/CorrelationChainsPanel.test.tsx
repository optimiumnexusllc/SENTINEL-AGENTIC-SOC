import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { CorrelationChainsPanel } from '@/components/CorrelationChainsPanel';

const EXPECTED_CHAINS = 8;

describe('CorrelationChainsPanel', () => {
  it('affiche l’inventaire des 8 chaînes avec leur technique', () => {
    render(<CorrelationChainsPanel />);
    const region = screen.getByRole('region', { name: 'Chaînes de corrélation XDR' });
    expect(within(region).getByRole('heading')).toHaveTextContent(`${EXPECTED_CHAINS} couvertes`);
    expect(within(region).getAllByRole('listitem')).toHaveLength(EXPECTED_CHAINS);
    expect(within(region).getByText('T1562')).toBeInTheDocument();
    expect(within(region).getByText('T1041')).toBeInTheDocument();
  });

  it('marque la criticité par le texte (pas la couleur seule)', () => {
    render(<CorrelationChainsPanel />);
    const region = screen.getByRole('region', { name: 'Chaînes de corrélation XDR' });
    expect(within(region).getAllByText('Critique').length).toBeGreaterThan(0);
    expect(within(region).getAllByText('Élevée').length).toBeGreaterThan(0);
  });
});
