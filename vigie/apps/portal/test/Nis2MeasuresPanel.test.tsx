import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { Nis2MeasuresPanel } from '@/components/Nis2MeasuresPanel';
import type { Nis2MeasuresCoverage } from '@/lib/types';

const TWO = 2;
const COVERAGE: Nis2MeasuresCoverage = {
  framework: 'NIS2',
  article: 'art. 21(2)',
  url: 'https://eur-lex.europa.eu/eli/dir/2022/2555/oj#art_21',
  measures: [
    { point: 'b', title: 'Gestion des incidents', status: 'covered', controls: ['Cycle de vie des incidents (SLA)'] },
    {
      point: 'g',
      title: 'Hygiène et formation',
      status: 'out_of_scope',
      controls: [],
      note: 'Mesure organisationnelle — hors périmètre de la plateforme.',
    },
  ],
  summary: { covered: 1, partial: 0, out_of_scope: 1, total: TWO },
};

const nameHasLex = (name: string): boolean => name.includes('Lex');
const textHasOutOfScope = (content: string): boolean => content.includes('hors périmètre de la plateforme');

describe('Nis2MeasuresPanel', () => {
  it('affiche le statut en toutes lettres (jamais la couleur seule) et les contrôles', () => {
    render(<Nis2MeasuresPanel coverage={COVERAGE} />);
    const region = screen.getByRole('region', { name: 'Couverture des mesures NIS2 (art. 21.2)' });
    expect(within(region).getByText('21(2)(b)')).toBeInTheDocument();
    expect(within(region).getByText('Couvert')).toBeInTheDocument();
    expect(within(region).getByText('Hors périmètre')).toBeInTheDocument();
    expect(within(region).getByText('Cycle de vie des incidents (SLA)')).toBeInTheDocument();
  });

  it('cite la source EUR‑Lex et affiche la note d’honnêteté d’une mesure hors périmètre', () => {
    render(<Nis2MeasuresPanel coverage={COVERAGE} />);
    const region = screen.getByRole('region', { name: 'Couverture des mesures NIS2 (art. 21.2)' });
    const link = within(region).getByRole('link', { name: nameHasLex });
    expect(link).toHaveAttribute('href', COVERAGE.url);
    expect(within(region).getByText(textHasOutOfScope)).toBeInTheDocument();
  });
});
