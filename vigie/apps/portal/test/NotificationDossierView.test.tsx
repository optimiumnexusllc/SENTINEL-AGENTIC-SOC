import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { NotificationDossierView } from '@/components/NotificationDossierView';
import type { NotificationDossier } from '@/lib/types';

const APPLICABLE = 1;

function dossier(partial: Partial<NotificationDossier>): NotificationDossier {
  return {
    incident_ref: 'WZ-1',
    aware_at: '2026-12-16T03:40:00Z',
    assessed_at: '2026-12-16T12:00:00Z',
    severity: 'S1',
    applicable_count: APPLICABLE,
    profile_declared: true,
    breach_nature: null,
    breach_guidance: null,
    disclaimer: 'Calcul d’échéances, non un avis juridique.',
    regimes: [],
    ...partial,
  };
}

const NIS2: NotificationDossier['regimes'][number] = {
  id: 'NIS2_art23',
  label: 'NIS2 — notification d’incident significatif',
  ref: 'http://data.europa.eu/eli/dir/2022/2555/oj',
  recipients: 'CSIRT national',
  required_content: ['Nature de l’incident', 'Mesures prises'],
  steps: [
    { step: 'early_warning', description: 'Alerte précoce', deadline: '2026-12-17T03:40:00Z', status: { state: 'overdue', note: 'dépassé' } },
    { step: 'notification', description: 'Notification', deadline: '2026-12-19T03:40:00Z', status: { state: 'upcoming', note: '' } },
  ],
};

describe('NotificationDossierView', () => {
  it('rend chaque régime avec ses étapes datées et l’état d’échéance', () => {
    render(<NotificationDossierView dossier={dossier({ regimes: [NIS2] })} />);
    expect(screen.getByRole('heading', { name: NIS2.label })).toBeInTheDocument();
    expect(screen.getByText('Alerte précoce')).toBeInTheDocument();
    expect(screen.getByText('En retard')).toBeInTheDocument(); // badge d'état
    expect(screen.getByText('Contenu requis')).toBeInTheDocument();
  });

  it('avertit quand le profil réglementaire n’est pas déclaré', () => {
    render(<NotificationDossierView dossier={dossier({ profile_declared: false })} />);
    expect(screen.getByRole('alert')).toHaveTextContent('non déclaré');
  });

  it('affiche le disclaimer (non un avis juridique)', () => {
    render(<NotificationDossierView dossier={dossier({})} />);
    expect(screen.getByText('Calcul d’échéances, non un avis juridique.')).toBeInTheDocument();
  });

  it('qualifie la nature de l’atteinte et affiche la consigne de rédaction', () => {
    render(
      <NotificationDossierView
        dossier={dossier({
          breach_nature: 'availability',
          breach_guidance: 'Atteinte à la disponibilité : évaluer la perte irréversible.',
        })}
      />,
    );
    expect(screen.getByText('Disponibilité (destruction / chiffrement)')).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent('perte irréversible');
  });
});
