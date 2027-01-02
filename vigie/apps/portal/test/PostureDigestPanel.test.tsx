import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { PostureDigestPanel } from '@/components/PostureDigestPanel';
import { postureDigestView } from '@/lib/posture-digest';
import digest from '@/lib/posture-digest.json';

describe('PostureDigestPanel', () => {
  it('rend la note globale et les chiffres clés', () => {
    render(<PostureDigestPanel />);
    expect(screen.getByLabelText('Synthèse de posture de détection de la plateforme')).toBeTruthy();
    const hasGrade = (t: string): boolean => t.includes('Posture de détection') && t.includes('note');
    expect(screen.getByText(hasGrade)).toBeTruthy();
  });

  it('affiche chaque risque en tête, sévérité en toutes lettres (WCAG)', () => {
    render(<PostureDigestPanel />);
    const view = postureDigestView();
    expect(view.risks.length).toBeGreaterThan(0);
    for (const risk of view.risks) {
      const hasText = (t: string): boolean => t.includes(risk.text);
      expect(screen.getByText(hasText)).toBeTruthy();
    }
    // La sévérité est rendue par un mot, pas seulement une couleur.
    const labels = ['Élevé', 'Moyen'];
    expect(labels.some((label) => screen.queryAllByText(label).length > 0)).toBe(true);
  });

  it('la vue reflète fidèlement le JSON exporté (source unique)', () => {
    const view = postureDigestView();
    expect(view.maturityScore).toBe(digest.maturity.score);
    expect(view.maturityGrade).toBe(digest.maturity.grade);
    expect(view.techniquesTotal).toBe(digest.techniques_total);
    expect(view.risks.length).toBe(digest.headline_risks.length);
  });
});
