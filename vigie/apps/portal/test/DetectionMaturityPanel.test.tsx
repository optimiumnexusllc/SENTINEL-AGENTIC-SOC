import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DetectionMaturityPanel } from '@/components/DetectionMaturityPanel';
import { detectionMaturity } from '@/lib/detection-maturity';

describe('DetectionMaturityPanel', () => {
  it('affiche la maturité plateforme : tactiques couvertes, priorité et angles morts', () => {
    const m = detectionMaturity();
    render(<DetectionMaturityPanel />);
    const region = screen.getByRole('region', { name: 'Maturité de détection de la plateforme' });
    expect(within(region).getByText(`${m.tacticsCovered}/${m.tacticsTotal}`)).toBeInTheDocument();
    expect(within(region).getByText((c) => c.includes('Priorité : renforcer'))).toBeInTheDocument();
    if (m.blind.length > 0) {
      expect(within(region).getByText((c) => c.includes('Tactiques aveugles'))).toBeInTheDocument();
    }
  });
});
