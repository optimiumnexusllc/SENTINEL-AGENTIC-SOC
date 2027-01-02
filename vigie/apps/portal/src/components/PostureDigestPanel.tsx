import type { ReactElement } from 'react';
import { postureDigestView, type HeadlineRisk } from '@/lib/posture-digest';

const FULL = 100;

function severityLabel(severity: string): string {
  if (severity === 'high') return 'Élevé';
  return 'Moyen';
}

function RiskRow({ risk }: { risk: HeadlineRisk }): ReactElement {
  return (
    <li className={`posture-risk posture-risk-${risk.severity}`}>
      <span className="posture-risk-sev">{severityLabel(risk.severity)}</span>
      <span className="posture-risk-text">{risk.text}</span>
    </li>
  );
}

/**
 * Tuile « Posture de détection (plateforme) » — la face portail de `sentinel-soc digest` :
 * la synthèse condensée (note globale, chiffres clés, risques en tête) lue depuis le catalogue
 * EXPORTÉ (posture-digest.json, source unique, garde CI). Niveau plateforme, indépendant du
 * tenant — jamais une pénalité factice. Les risques sont dérivés des faits, classés par
 * sévérité ; le sens passe par le texte (WCAG), pas seulement la couleur.
 */
export function PostureDigestPanel(): ReactElement {
  const d = postureDigestView();
  const blind = d.blindTactics.length > 0 ? d.blindTactics.join(', ') : 'aucune';
  const critical = d.criticalSource
    ? ` (plus critique : ${d.criticalSource}, source unique de ${d.criticalSoleSource})`
    : '';
  return (
    <section className="posture-digest-panel" aria-label="Synthèse de posture de détection de la plateforme">
      <h2>Posture de détection — {d.maturityScore}/{FULL} (note {d.maturityGrade})</h2>
      <ul className="posture-facts">
        <li>Techniques au catalogue : <strong>{d.techniquesTotal}</strong></li>
        <li>Tactiques couvertes : <strong>{d.tacticsCovered}/{d.tacticsTotal}</strong> (aveugles : {blind})</li>
        <li>Complétude de détection : <strong>{d.completenessPct}%</strong> (sans réponse : {d.detectionOnly})</li>
        <li>Sources de collecte : <strong>{d.sourcesTotal}</strong>{critical}</li>
      </ul>
      {d.risks.length > 0 ? (
        <div className="posture-risks-block">
          <h3>Risques en tête</h3>
          <ul className="posture-risks">
            {d.risks.map((risk) => (
              <RiskRow key={risk.kind} risk={risk} />
            ))}
          </ul>
        </div>
      ) : (
        <p className="posture-no-risk">Aucun risque en tête</p>
      )}
    </section>
  );
}
