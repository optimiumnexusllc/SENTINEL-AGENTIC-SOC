import { render, screen, within } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { IncidentsTable } from '@/components/IncidentsTable';
import type { Incident, PendingDeadline } from '@/lib/types';

const REMAIN_18 = 18;

// La table importe une server action ('use server') : on la neutralise au rendu.
vi.mock('@/app/incidents/actions', () => ({ ackIncidentAction: vi.fn() }));

const COLUMN_COUNT = 6;
const COLUMN_COUNT_WITH_ACK = 7;

const ROWS: Incident[] = [
  { id: 'i1', ref: 'WZ-1', severity: 'S1', status: 'open', aware_at: '2026-12-16T03:40:00Z', created_at: '2026-12-16T03:40:00Z', personal_data: true, high_risk: false, breach_nature: 'confidentiality' },
  { id: 'i2', ref: 'WZ-2', severity: 'S3', status: 'contained', aware_at: '2026-12-16T02:00:00Z', created_at: '2026-12-16T02:00:00Z', personal_data: false, high_risk: false, breach_nature: null },
];

describe('IncidentsTable', () => {
  it('rend les incidents avec un lien vers le dossier', () => {
    render(<IncidentsTable items={ROWS} />);
    const table = screen.getByRole('table', { name: 'Incidents' });
    expect(within(table).getByText('WZ-1')).toBeInTheDocument();
    const links = within(table).getAllByRole('link', { name: 'Dossier réglementaire' });
    expect(links.some((l) => l.getAttribute('href') === '/incidents/i1/notification')).toBe(true);
    expect(within(table).getByText('Oui')).toBeInTheDocument(); // données personnelles
    // La nature de l'atteinte est affichée pour l'incident qui la porte.
    expect(within(table).getByText('confidentialité')).toBeInTheDocument();
  });

  it('affiche la pastille d’échéance réglementaire (art. 33) sur l’incident concerné', () => {
    const deadlines = new Map<string, PendingDeadline>([
      ['WZ-1', {
        incident_ref: 'WZ-1', regime_id: 'gdpr', regime_label: 'RGPD', regime_ref: 'art. 33',
        step: 'notify_authority', description: 'Notifier', deadline: '2026-12-30T00:00:00Z',
        state: 'due_soon', remaining_h: REMAIN_18,
      }],
    ]);
    render(<IncidentsTable items={ROWS} deadlines={deadlines} />);
    const table = screen.getByRole('table');
    // Sens porté par le texte, lisible au lecteur d'écran.
    expect(within(table).getByText('RGPD, art. 33 : Échéance proche, 18 h restantes')).toBeInTheDocument();
    expect(within(table).getByText('art. 33 — Échéance proche')).toBeInTheDocument();
    // WZ-2 n'a pas d'échéance -> une seule pastille dans toute la table.
    expect(within(table).getAllByText('art. 33 — Échéance proche')).toHaveLength(1);
  });

  it('annonce l’état vide via role=status', () => {
    render(<IncidentsTable items={[]} />);
    expect(screen.getByRole('status')).toHaveTextContent('Aucun incident');
  });

  it('n’expose pas l’acquittement sans le droit (canAck=false)', () => {
    render(<IncidentsTable items={ROWS} />);
    const table = screen.getByRole('table');
    expect(within(table).getAllByRole('columnheader')).toHaveLength(COLUMN_COUNT);
    expect(screen.queryByRole('button', { name: 'Acquitter' })).not.toBeInTheDocument();
  });

  it('offre « Acquitter » aux responders, seulement sur un incident ouvert', () => {
    render(<IncidentsTable items={ROWS} canAck />);
    const table = screen.getByRole('table');
    expect(within(table).getAllByRole('columnheader')).toHaveLength(COLUMN_COUNT_WITH_ACK);
    // WZ-1 est 'open' -> bouton ; WZ-2 'contained' -> pas de bouton.
    expect(screen.getAllByRole('button', { name: 'Acquitter' })).toHaveLength(1);
  });
});
