import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { MeasuresCoveragePanel } from '@/components/MeasuresCoveragePanel';
import type { FrameworkCoverage } from '@/lib/types';

const TWO = 2;
const COVERAGE: FrameworkCoverage = {
  framework: 'NIS2',
  article: 'art. 21(2)',
  url: 'https://eur-lex.europa.eu/eli/dir/2022/2555/oj#art_21',
  measures: [
    { ref: '21(2)(b)', title: 'Gestion des incidents', status: 'covered', controls: ['Cycle de vie des incidents (SLA)'] },
    {
      ref: '21(2)(g)',
      title: 'Hygiène et formation',
      status: 'out_of_scope',
      controls: [],
      note: 'Mesure organisationnelle — hors périmètre de la plateforme.',
    },
  ],
  summary: { covered: 1, partial: 0, out_of_scope: 1, total: TWO },
};

const DORA: FrameworkCoverage = {
  framework: 'DORA',
  article: 'chap. II (art. 8-24)',
  url: 'https://eur-lex.europa.eu/eli/reg/2022/2554/oj#art_8',
  measures: [{ ref: 'art. 10', title: 'Détection', status: 'covered', controls: ['Détections corrélées'] }],
  summary: { covered: 1, partial: 0, out_of_scope: 0, total: 1 },
};

const nameHasLex = (name: string): boolean => name.includes('Lex');
const textHasOutOfScope = (content: string): boolean => content.includes('hors périmètre de la plateforme');

describe('MeasuresCoveragePanel', () => {
  it('affiche la référence et le statut en toutes lettres (jamais la couleur seule)', () => {
    render(<MeasuresCoveragePanel coverage={COVERAGE} />);
    const region = screen.getByRole('region', { name: 'Couverture NIS2 (art. 21(2))' });
    expect(within(region).getByText('21(2)(b)')).toBeInTheDocument();
    expect(within(region).getByText('Couvert')).toBeInTheDocument();
    expect(within(region).getByText('Hors périmètre')).toBeInTheDocument();
    expect(within(region).getByText('Cycle de vie des incidents (SLA)')).toBeInTheDocument();
  });

  it('cite la source EUR‑Lex et affiche la note d’honnêteté d’une mesure hors périmètre', () => {
    render(<MeasuresCoveragePanel coverage={COVERAGE} />);
    const region = screen.getByRole('region', { name: 'Couverture NIS2 (art. 21(2))' });
    const link = within(region).getByRole('link', { name: nameHasLex });
    expect(link).toHaveAttribute('href', COVERAGE.url);
    expect(within(region).getByText(textHasOutOfScope)).toBeInTheDocument();
  });

  it('est générique : rend aussi un cadre DORA avec ses références d’articles', () => {
    render(<MeasuresCoveragePanel coverage={DORA} />);
    const region = screen.getByRole('region', { name: 'Couverture DORA (chap. II (art. 8-24))' });
    expect(within(region).getByText('art. 10')).toBeInTheDocument();
    expect(within(region).getByText('Détection')).toBeInTheDocument();
  });
});
