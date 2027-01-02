import type { ReactElement } from 'react';
import { remediationView, type RemediationItem } from '@/lib/remediation';

const FULL = 100;

const AXIS_LABELS: Record<string, string> = {
  breadth: 'largeur',
  depth: 'profondeur',
  resilience: 'résilience',
};

function priorityLabel(priority: string): string {
  if (priority === 'high') return 'Prioritaire';
  if (priority === 'medium') return 'Secondaire';
  return 'Mineur';
}

function gainLabel(item: RemediationItem): string {
  const axis = AXIS_LABELS[item.axis] ?? item.axis;
  if (item.scoreGain === null) return `${axis} · gain non chiffré`;
  return `${axis} · +${item.scoreGain} pts`;
}

function ActionRow({ item }: { item: RemediationItem }): ReactElement {
  return (
    <li className={`remediation-item remediation-${item.priority}`}>
      <div className="remediation-head">
        <span className="remediation-prio">{priorityLabel(item.priority)}</span>
        <span className="remediation-gain">{gainLabel(item)}</span>
      </div>
      <p className="remediation-action">{item.action}</p>
      <p className="remediation-why">{item.rationale}</p>
    </li>
  );
}

/**
 * Tuile « Prochaines actions » — la face portail de `sentinel-soc remediate` : le plan de
 * remédiation priorisé et chiffré, lu depuis le catalogue EXPORTÉ (remediation.json, source
 * unique, garde CI). Niveau plateforme, indépendant du tenant. La note potentielle et le gain
 * chiffrable sont affichés en toutes lettres (pas seulement une barre) ; la priorité est un mot
 * (WCAG), pas seulement une couleur.
 */
export function RemediationPanel(): ReactElement {
  const r = remediationView();
  return (
    <section className="remediation-panel" aria-label="Plan de remédiation de posture de la plateforme">
      <h2>Prochaines actions — {r.currentScore}/{FULL} → <strong>{r.potentialScore}/{FULL}</strong> (gain chiffrable +{r.quantifiedGain})</h2>
      {r.items.length > 0 ? (
        <ol className="remediation-list">
          {r.items.map((item) => (
            <ActionRow key={item.kind} item={item} />
          ))}
        </ol>
      ) : (
        <p className="remediation-none">Aucune action — posture sans lacune résiduelle</p>
      )}
    </section>
  );
}
