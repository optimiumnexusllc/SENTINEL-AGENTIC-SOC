import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { FrameworksSummaryPanel } from '@/components/FrameworksSummaryPanel';
import type { FrameworksSummary } from '@/lib/types';

const TWO = 2;
const THREE = 3;
const FOUR = 4;
const FIVE = 5;
const EIGHT = 8;
const NINE = 9;
const TEN = 10;
const EIGHTEEN = 18;
const PCT_NIS2 = 40;
const PCT_DORA = 63;

const SUMMARY: FrameworksSummary = {
  frameworks: [
    { framework: 'NIS2', article: 'art. 21(2)', url: 'https://eur-lex.europa.eu/eli/dir/2022/2555/oj#art_21', covered: FOUR, partial: FIVE, out_of_scope: 1, total: TEN, coverage_pct: PCT_NIS2 },
    { framework: 'DORA', article: 'chap. II', url: 'https://eur-lex.europa.eu/eli/reg/2022/2554/oj#art_8', covered: FIVE, partial: THREE, out_of_scope: 0, total: EIGHT, coverage_pct: PCT_DORA },
  ],
  overall: { covered: NINE, partial: EIGHT, out_of_scope: 1, total: EIGHTEEN },
  priorities: [
    { framework: 'NIS2', ref: '21(2)(a)', title: 'Analyse des risques', path: 'Formaliser la politique SSI' },
    { framework: 'DORA', ref: 'art. 9', title: 'Protection et prévention', path: 'Chiffrement au déploiement' },
  ],
};

describe('FrameworksSummaryPanel', () => {
  it('affiche le taux de couverture par cadre en texte (jamais la barre seule)', () => {
    render(<FrameworksSummaryPanel summary={SUMMARY} />);
    const region = screen.getByRole('region', { name: 'Synthèse multi-cadres de conformité' });
    expect(within(region).getByText('40% couvert')).toBeInTheDocument();
    expect(within(region).getByText('63% couvert')).toBeInTheDocument();
    expect(within(region).getByRole('heading', { level: TWO })).toHaveTextContent('sur 18 mesures');
  });

  it('liste les mesures partielles à combler en priorité, attribuées à leur cadre', () => {
    render(<FrameworksSummaryPanel summary={SUMMARY} />);
    const region = screen.getByRole('region', { name: 'Synthèse multi-cadres de conformité' });
    expect(within(region).getByText('NIS2 21(2)(a)')).toBeInTheDocument();
    expect(within(region).getByText('DORA art. 9')).toBeInTheDocument();
    // La feuille de route montre l'étape concrète pour passer à « couverte ».
    expect(within(region).getByText((c) => c.includes('Formaliser la politique SSI'))).toBeInTheDocument();
  });
});
