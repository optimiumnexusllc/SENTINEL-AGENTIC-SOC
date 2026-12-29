import type { ReactElement } from 'react';
import type { Scorecard } from '@/lib/types';

const GOOD_GRADES: readonly string[] = ['A', 'B'];

/** Minutes lisibles ou tiret si la mesure n'existe pas encore (null, pas 0). */
function fmt(m: number | null): string {
  return m === null ? '—' : `${m} min`;
}

/**
 * Carte de score du tenant : note globale A→F + les KPI clés (MTTA/MTTR incidents,
 * MTTR remédiation) et les constats. Le sens passe par la lettre et le texte,
 * jamais par la couleur seule (WCAG). Capstone des métriques opérationnelles.
 */
export function ScorecardBadge({
  scorecard,
  showHeadline = true,
}: {
  scorecard: Scorecard;
  showHeadline?: boolean;
}): ReactElement {
  const healthy = GOOD_GRADES.includes(scorecard.grade);
  const i = scorecard.incidents;
  const v = scorecard.vulnerabilities;
  return (
    <section className="scorecard" aria-label="Carte de score">
      {showHeadline && (
        <div className={healthy ? 'banner banner-ok' : 'banner banner-warn'} role="status">
          <strong>Note {scorecard.grade}</strong> · score {scorecard.score}/100
          {' '}— réponse incidents &amp; remédiation vulnérabilités
        </div>
      )}
      <ul>
        <li>Incidents : MTTA {fmt(i.mtta_minutes)} · MTTR {fmt(i.mttr_minutes)} · {i.ack_overdue} ack en retard · {i.resolution_overdue} résolution(s) en retard · {i.unassigned_open} non assigné(s)</li>
        <li>Vulnérabilités : MTTR {fmt(v.mttr_minutes)} · {v.open} ouverte(s) · {v.sla_overdue} hors SLA · {v.unassigned_open} sans responsable</li>
      </ul>
      {scorecard.findings.length > 0 && (
        <ul aria-label="Constats">
          {scorecard.findings.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
