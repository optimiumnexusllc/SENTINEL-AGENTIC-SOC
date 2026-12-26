import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { KpiTiles } from '@/components/KpiTiles';
import type { DashboardSummary } from '@/lib/types';

const PENDING = 3;
const S1 = 2;
const INC_TOTAL = 5;
const VULN_TOTAL = 7;
const RUNS = 4;

const SUMMARY: DashboardSummary = {
  incidents: { total: INC_TOTAL, by_severity: { S1 } },
  vulnerabilities: { total: VULN_TOTAL, by_band: { P1: 1 } },
  playbooks: { runs: RUNS, pending_approvals: PENDING },
  posture: { verdict: 'ok', sla_overdue: 0, incidents_overdue: 0, findings: [] },
};

describe('KpiTiles', () => {
  it('affiche les valeurs clés et des liens vers les vues', () => {
    render(<KpiTiles summary={SUMMARY} />);
    expect(screen.getByText('Incidents critiques (S1)').closest('a')).toHaveAttribute('href', '/incidents');
    expect(screen.getByText('Actions à approuver').closest('a')).toHaveAttribute('href', '/playbooks');
    expect(screen.getByText(String(PENDING))).toBeInTheDocument();
  });

  it('met la tuile « à approuver » en alerte quand > 0', () => {
    const { container } = render(<KpiTiles summary={SUMMARY} />);
    const warnTile = container.querySelector('.kpi[data-tone="warning"]');
    expect(warnTile).not.toBeNull();
    expect(warnTile?.textContent).toContain('Actions à approuver');
  });

  it('gère les sévérités/bandes absentes sans planter (0 par défaut)', () => {
    const empty: DashboardSummary = {
      incidents: { total: 0, by_severity: {} },
      vulnerabilities: { total: 0, by_band: {} },
      playbooks: { runs: 0, pending_approvals: 0 },
      posture: { verdict: 'ok', sla_overdue: 0, incidents_overdue: 0, findings: [] },
    };
    render(<KpiTiles summary={empty} />);
    // Aucune tuile en alerte quand rien n'est en attente.
    expect(screen.getByText('Actions à approuver').closest('.kpi')?.getAttribute('data-tone')).toBeNull();
  });
});
