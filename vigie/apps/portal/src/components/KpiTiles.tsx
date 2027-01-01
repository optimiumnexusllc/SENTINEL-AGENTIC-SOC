import type { ReactElement } from 'react';
import type { DashboardSummary, DeadlineSummary } from '@/lib/types';

const NONE = 0;

interface Tile {
  label: string;
  value: number | string;
  href: string;
  tone?: string;
}

function deadlineValue(overdue: number, next: DeadlineSummary['next']): string {
  if (overdue > NONE) return `${overdue} dépassée(s)`;
  if (next !== null && next.remaining_h !== null) return `${next.remaining_h} h`;
  return 'à venir';
}

// Tuile « prochaine échéance réglementaire » dérivée de la synthèse serveur. Omise si null
// (regtimer indisponible -> dégradation honnête, pas de tuile factice) ou si rien en attente.
function deadlineTile(deadlines: DeadlineSummary | null | undefined): Tile | null {
  if (deadlines === null || deadlines === undefined) return null;
  const { next, overdue, due_soon: dueSoon } = deadlines;
  if (next === null && overdue === NONE) return null;
  const warn = overdue > NONE || dueSoon > NONE;
  const value = deadlineValue(overdue, next);
  return { label: 'Prochaine échéance régl.', value, href: '/incidents', tone: warn ? 'warning' : undefined };
}

/**
 * Tuiles KPI du tableau de bord. Chaque tuile porte son sens par le texte
 * (valeur + libellé) et mène à la vue détaillée. « À approuver » passe en tone
 * d'alerte quand > 0 (sans dépendre de la couleur seule).
 */
export function KpiTiles({ summary, deadlines }: { summary: DashboardSummary; deadlines?: DeadlineSummary | null }): ReactElement {
  const pending = summary.playbooks.pending_approvals;
  const tiles: Tile[] = [
    { label: 'Incidents', value: summary.incidents.total, href: '/incidents' },
    { label: 'Incidents critiques (S1)', value: summary.incidents.by_severity.S1 ?? 0, href: '/incidents' },
    { label: 'Vulnérabilités P1', value: summary.vulnerabilities.by_band.P1 ?? 0, href: '/vulnerabilities' },
    { label: 'Vulnérabilités', value: summary.vulnerabilities.total, href: '/vulnerabilities' },
    { label: 'Actions à approuver', value: pending, href: '/playbooks', tone: pending > 0 ? 'warning' : undefined },
    { label: 'Exécutions de playbook', value: summary.playbooks.runs, href: '/playbooks' },
  ];
  const deadline = deadlineTile(deadlines);
  if (deadline !== null) tiles.push(deadline);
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
