import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DataSourceCoveragePanel } from '@/components/DataSourceCoveragePanel';

describe('DataSourceCoveragePanel', () => {
  it('rend les sources et la source la plus critique', () => {
    render(<DataSourceCoveragePanel />);
    expect(screen.getByLabelText('Sources de collecte de la plateforme')).toBeTruthy();
    const hasCritical = (text: string): boolean => text.includes('Source la plus critique');
    expect(screen.getByText(hasCritical)).toBeTruthy();
  });

  it('marque « seule source » les points de défaillance uniques en toutes lettres', () => {
    render(<DataSourceCoveragePanel />);
    const hasSole = (text: string): boolean => text.includes('seule source de');
    expect(screen.getAllByText(hasSole).length).toBeGreaterThan(0);
  });
});
