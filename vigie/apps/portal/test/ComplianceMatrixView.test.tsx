import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { ComplianceMatrixView } from '@/components/ComplianceMatrixView';
import type { ComplianceMatrix } from '@/lib/types';

function matrix(declared: boolean, craApplicable: boolean): ComplianceMatrix {
  return {
    declared,
    profile: { is_manufacturer: craApplicable, is_essential_entity: false, is_financial_entity: false },
    regimes: [
      {
        id: 'cra-14',
        framework: 'CRA',
        article: 'art. 14',
        title: 'Signalement fabricant',
        url: 'https://eur-lex.europa.eu/eli/reg/2024/2847/oj#art_14',
        applicable: craApplicable,
        basis: 'Fabricant déclaré.',
        deadlines: [{ label: 'Alerte précoce', within: '≤ 24 h' }],
      },
    ],
  };
}

describe('ComplianceMatrixView', () => {
  it('montre les échéances d’un régime applicable et le lien EUR‑Lex', () => {
    render(<ComplianceMatrixView matrix={matrix(true, true)} />);
    expect(screen.getByText('Applicable')).toBeInTheDocument();
    expect(screen.getByText('≤ 24 h')).toBeInTheDocument();
    expect(screen.getByRole('link')).toHaveAttribute('href', expect.stringContaining('2024/2847'));
  });

  it('cache les échéances d’un régime non applicable et avertit si non déclaré', () => {
    render(<ComplianceMatrixView matrix={matrix(false, false)} />);
    expect(screen.getByText('Non applicable')).toBeInTheDocument();
    expect(screen.queryByText('≤ 24 h')).not.toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('non déclaré');
  });
});
