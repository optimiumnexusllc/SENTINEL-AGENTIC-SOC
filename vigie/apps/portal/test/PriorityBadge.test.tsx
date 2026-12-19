import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PriorityBadge } from '@/components/PriorityBadge';

describe('PriorityBadge', () => {
  it('porte le sens par le texte (pas seulement la couleur — WCAG 1.4.1)', () => {
    render(<PriorityBadge band="P1" />);
    expect(screen.getByText('P1 · Critique')).toBeInTheDocument();
  });

  it('expose le tone et le SLA sans dépendre de la couleur', () => {
    const { container } = render(<PriorityBadge band="P2" />);
    const badge = container.querySelector('.badge');
    expect(badge?.getAttribute('data-tone')).toBe('warning');
    expect(badge?.getAttribute('title')).toContain('SLA');
  });
});
