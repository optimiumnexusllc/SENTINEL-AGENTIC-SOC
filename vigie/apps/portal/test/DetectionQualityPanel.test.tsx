import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { DetectionQualityPanel } from '@/components/DetectionQualityPanel';

describe('DetectionQualityPanel', () => {
  it('rend la complétude et les catégories', () => {
    render(<DetectionQualityPanel />);
    expect(screen.getByLabelText('Détection actionnable de la plateforme')).toBeTruthy();
    const hasComplete = (t: string): boolean => t.includes('complètes (source + réponse)');
    expect(screen.getByText(hasComplete)).toBeTruthy();
    const hasNoResp = (t: string): boolean => t.includes('détection sans réponse');
    expect(screen.getByText(hasNoResp)).toBeTruthy();
  });
});
