import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DecisionProvenance } from '@/components/DecisionProvenance';
import type { PlaybookAction } from '@/lib/types';

const BASE: PlaybookAction = {
  id: 'a1',
  run_id: 'r1',
  action_kind: 'isolate_host',
  description: 'Isoler l’hôte',
  risk: 'high',
  decision: 'needs_approval',
  guard_reason: null,
  state: 'proposed',
  decided_by: null,
  decided_at: null,
};

describe('DecisionProvenance', () => {
  it('n’affiche rien tant que l’action n’est pas décidée', () => {
    const { container } = render(<DecisionProvenance action={BASE} />);
    expect(container).toBeEmptyDOMElement();
  });

  it('affiche qui a décidé et quand une fois l’action approuvée', () => {
    const decided: PlaybookAction = { ...BASE, state: 'approved', decided_by: 'u-9', decided_at: '2026-06-01T10:00:00Z' };
    render(<DecisionProvenance action={decided} />);
    expect(screen.getByText((t) => t.startsWith('Approuvé par'))).toBeInTheDocument();
    expect(screen.getByText('u-9')).toBeInTheDocument();
    expect(screen.getByText((t) => t.includes('2026'))).toBeInTheDocument();
  });
});
