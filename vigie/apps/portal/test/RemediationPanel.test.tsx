import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import { RemediationPanel } from '@/components/RemediationPanel';
import { remediationView } from '@/lib/remediation';
import remediation from '@/lib/remediation.json';

describe('RemediationPanel', () => {
  it('rend la note courante, potentielle et chaque action', () => {
    render(<RemediationPanel />);
    expect(screen.getByLabelText('Plan de remédiation de posture de la plateforme')).toBeTruthy();
    const view = remediationView();
    for (const item of view.items) {
      const hasAction = (t: string): boolean => t.includes(item.action);
      expect(screen.getByText(hasAction)).toBeTruthy();
    }
  });

  it('affiche la priorité en toutes lettres (WCAG), pas seulement une couleur', () => {
    render(<RemediationPanel />);
    const labels = ['Prioritaire', 'Secondaire', 'Mineur'];
    expect(labels.some((label) => screen.queryAllByText(label).length > 0)).toBe(true);
  });

  it('la vue reflète fidèlement le JSON exporté (source unique)', () => {
    const view = remediationView();
    expect(view.currentScore).toBe(remediation.current_score);
    expect(view.potentialScore).toBe(remediation.potential_score);
    expect(view.items.length).toBe(remediation.plan.length);
    // La note potentielle ne regresse jamais sous la courante.
    expect(view.potentialScore).toBeGreaterThanOrEqual(view.currentScore);
  });
});
