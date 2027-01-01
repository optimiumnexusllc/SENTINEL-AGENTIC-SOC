import { render, screen, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AttackCoveragePanel } from '@/components/AttackCoveragePanel';
import type { DetectionItem } from '@/lib/types';

function det(mitre: string): DetectionItem {
  return { id: `i-${mitre}`, ref: 'INC-1', severity: 'high', mitre, source_ip: null, status: 'open', ack_status: 'new', aware_at: null };
}

describe('AttackCoveragePanel', () => {
  it('affiche la ligne « Priorité detection-engineering » avec la tactique à renforcer', () => {
    render(<AttackCoveragePanel detections={[det('T1021')]} />);
    const region = screen.getByRole('region', { name: 'Couverture ATT&CK' });
    const prio = within(region).getByText((c) => c.includes('Priorité detection-engineering'));
    expect(prio).toBeInTheDocument();
    expect(prio.textContent).toContain('renforcer');
  });

  it('ne rend rien sans tactique active', () => {
    const { container } = render(<AttackCoveragePanel detections={[]} />);
    expect(container.firstChild).toBeNull();
  });
});
