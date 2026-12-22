import type { ReactElement } from 'react';
import type { DashboardSummary } from '@/lib/types';

interface Tile {
  label: string;
  value: number;
  href: string;
  tone?: string;
}

/**
 * Tuiles KPI du tableau de bord. Chaque tuile porte son sens par le texte
 * (valeur + libellé) et mène à la vue détaillée. « À approuver » passe en tone
 * d'alerte quand > 0 (sans dépendre de la couleur seule).
 */
export function KpiTiles({ summary }: { summary: DashboardSummary }): ReactElement {
  const pending = summary.playbooks.pending_approvals;
  const tiles: Tile[] = [
    { label: 'Incidents', value: summary.incidents.total, href: '/incidents' },
    { label: 'Incidents critiques (S1)', value: summary.incidents.by_severity.S1 ?? 0, href: '/incidents' },
    { label: 'Vulnérabilités P1', value: summary.vulnerabilities.by_band.P1 ?? 0, href: '/vulnerabilities' },
    { label: 'Vulnérabilités', value: summary.vulnerabilities.total, href: '/vulnerabilities' },
    { label: 'Actions à approuver', value: pending, href: '/playbooks', tone: pending > 0 ? 'warning' : undefined },
    { label: 'Exécutions de playbook', value: summary.playbooks.runs, href: '/playbooks' },
  ];
  return (
    <ul className="kpis">
      {tiles.map((t) => (
        <li key={t.label} className="kpi" data-tone={t.tone}>
          <a href={t.href}>
            <span className="kpi-value">{t.value}</span>
            <span className="kpi-label">{t.label}</span>
          </a>
        </li>
      ))}
    </ul>
  );
}
