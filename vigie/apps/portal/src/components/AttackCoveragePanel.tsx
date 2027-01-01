import type { ReactElement } from 'react';
import type { DetectionItem } from '@/lib/types';
import { buildAttackCoverage } from '@/lib/attack-coverage';

const MIN_ACTIVE = 1;

/**
 * Panneau de couverture ATT&CK : projette les détections corrélées du tenant sur la chaîne
 * d'attaque (tactiques dans l'ordre kill-chain). Les tactiques actives sont mises en avant
 * avec le nombre de détections ; le sens passe par le texte (libellé + compteur + titre),
 * jamais la couleur seule (WCAG). N'affiche rien tant qu'aucune tactique n'est active.
 */
export function AttackCoveragePanel({ detections }: { detections: readonly DetectionItem[] }): ReactElement | null {
  const coverage = buildAttackCoverage(detections);
  if (coverage.activeCount < MIN_ACTIVE) return null;

  return (
    <section className="attack-coverage" aria-label="Couverture ATT&CK">
      <h2>
        Chaîne d’attaque ATT&amp;CK — {coverage.activeCount} tactique(s) active(s) sur {coverage.tactics.length}
      </h2>
      <ol className="attack-chain">
        {coverage.tactics.map((t) => (
          <li
            key={t.id}
            className={t.active ? 'tactic is-active' : 'tactic'}
            title={
              t.active
                ? `${t.techniques.join(', ')} — ${t.techniques.length} observée(s) / ${t.detectable} détectable(s)`
                : `Aucune détection — ${t.detectable} technique(s) détectable(s)`
            }
          >
            <span className="tactic-label">{t.label}</span>
            <span className="tactic-count">{t.active ? `${t.count} / ${t.detectable}` : `— / ${t.detectable}`}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
