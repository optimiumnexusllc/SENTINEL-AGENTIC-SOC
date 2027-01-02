import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MaturityIndexPanel } from '@/components/MaturityIndexPanel';

describe('MaturityIndexPanel', () => {
  it('rend le score, la note et le détail par axe', () => {
    render(<MaturityIndexPanel />);
    expect(screen.getByLabelText('Indice de maturité de détection de la plateforme')).toBeTruthy();
    const hasScore = (t: string): boolean => t.includes('Indice de maturité SOC') && t.includes('/100');
    expect(screen.getByText(hasScore)).toBeTruthy();
    expect(screen.getByText('Couverture des tactiques')).toBeTruthy();
  });
});
