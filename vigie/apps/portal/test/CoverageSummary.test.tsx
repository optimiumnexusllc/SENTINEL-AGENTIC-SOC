import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { CoverageSummary } from '@/components/CoverageSummary';

const EXPECTED_CHAINS = 9;
const HEADER_ROW = 1;

describe('CoverageSummary', () => {
  it('liste les 9 chaînes avec leur réponse dans un tableau', () => {
    render(<CoverageSummary />);
    const region = screen.getByRole('region', { name: 'Couverture détection vers réponse' });
    // en-tête + 9 lignes de données
    expect(within(region).getAllByRole('row')).toHaveLength(EXPECTED_CHAINS + HEADER_ROW);
    expect(within(region).getByText('Attaque sur identifiants / compte compromis')).toBeInTheDocument();
    expect(within(region).getByText('Exfiltration de données')).toBeInTheDocument();
  });

  it('annonce le nombre de chaînes dotées d’une réponse', () => {
    render(<CoverageSummary />);
    const region = screen.getByRole('region', { name: 'Couverture détection vers réponse' });
    // les 9 chaînes ont une réponse dédiée
    expect(within(region).getByText(String(EXPECTED_CHAINS))).toBeInTheDocument();
  });
});
