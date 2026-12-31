import { describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import { CorrelationChainsPanel } from '@/components/CorrelationChainsPanel';

const EXPECTED_CHAINS = 8;
const MS_PER_DAY = 86_400_000;

describe('CorrelationChainsPanel', () => {
  it('affiche l’inventaire des 8 chaînes avec leur technique', () => {
    render(<CorrelationChainsPanel />);
    const region = screen.getByRole('region', { name: 'Chaînes de corrélation XDR' });
    expect(within(region).getByRole('heading')).toHaveTextContent(`${EXPECTED_CHAINS} couvertes`);
    expect(within(region).getAllByRole('listitem')).toHaveLength(EXPECTED_CHAINS);
    expect(within(region).getByText('T1562')).toBeInTheDocument();
    expect(within(region).getByText('T1041')).toBeInTheDocument();
  });

  it('marque la criticité par le texte (pas la couleur seule)', () => {
    render(<CorrelationChainsPanel />);
    const region = screen.getByRole('region', { name: 'Chaînes de corrélation XDR' });
    expect(within(region).getAllByText('Critique').length).toBeGreaterThan(0);
    expect(within(region).getAllByText('Élevée').length).toBeGreaterThan(0);
  });

  it('affiche le playbook de réponse associé à chaque chaîne', () => {
    render(<CorrelationChainsPanel />);
    const region = screen.getByRole('region', { name: 'Chaînes de corrélation XDR' });
    expect(within(region).getByText('→ Altération des défenses (aveuglement du SOC)')).toBeInTheDocument();
    expect(within(region).getByText('→ Exfiltration de données')).toBeInTheDocument();
  });

  it('en mode observé, affiche le nombre de chaînes actives et les compteurs', () => {
    render(
      <CorrelationChainsPanel
        detections={[
          { id: 'a', ref: 'INC-1', severity: 'high', mitre: 'T1562', source_ip: null, status: 'open', ack_status: 'new', aware_at: null },
          { id: 'b', ref: 'INC-2', severity: 'high', mitre: 'T1041', source_ip: null, status: 'open', ack_status: 'new', aware_at: null },
        ]}
      />,
    );
    const region = screen.getByRole('region', { name: 'Chaînes de corrélation XDR' });
    expect(within(region).getByRole('heading')).toHaveTextContent('active(s) sur');
    expect(within(region).getAllByRole('listitem')).toHaveLength(EXPECTED_CHAINS);
  });

  it('affiche le détail par fenêtre (7 j / 30 j) sur une chaîne active récente', () => {
    const recent = new Date(Date.now() - MS_PER_DAY).toISOString(); // 1 jour
    render(
      <CorrelationChainsPanel
        detections={[
          { id: 'a', ref: 'INC-1', severity: 'high', mitre: 'T1041', source_ip: null, status: 'open', ack_status: 'new', aware_at: recent },
        ]}
      />,
    );
    const region = screen.getByRole('region', { name: 'Chaînes de corrélation XDR' });
    expect(within(region).getByText('1 (7j 1 · 30j 1)')).toBeInTheDocument();
  });
});
