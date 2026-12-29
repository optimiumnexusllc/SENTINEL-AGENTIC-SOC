import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DetectionsPanel } from '@/components/DetectionsPanel';
import type { DetectionsView } from '@/lib/types';

const VIEW: DetectionsView = {
  at: '2026-12-29T08:00:00.000Z',
  detections: [
    {
      id: 'i1', ref: 'SENTINEL-T1110.003-203.0.113.5', severity: 'S2',
      mitre: 'T1110.003', source_ip: '203.0.113.5', status: 'open',
      ack_status: 'on_track', aware_at: '2026-12-29T07:00:00.000Z',
    },
  ],
};

describe('DetectionsPanel', () => {
  it('affiche la technique ATT&CK, l’IP source et le statut, avec un lien vers l’incident', () => {
    render(<DetectionsPanel view={VIEW} />);
    const row = screen.getByText((c) => c.includes('T1110.003') && c.includes('203.0.113.5'));
    expect(row.closest('a')).toHaveAttribute('href', '/incidents');
    expect(row.textContent).toContain('dans les délais');
  });

  it('affiche un état vide quand il n’y a aucune détection', () => {
    render(<DetectionsPanel view={{ at: VIEW.at, detections: [] }} />);
    expect(screen.getByText((c) => c.includes('Aucune détection corrélée'))).toBeInTheDocument();
  });
});
