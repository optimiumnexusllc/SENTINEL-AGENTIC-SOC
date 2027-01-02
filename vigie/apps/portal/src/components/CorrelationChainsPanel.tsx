import type { ReactElement } from 'react';
import type { DetectionItem } from '@/lib/types';
import { buildChainCoverage, type ChainCoverageRow } from '@/lib/correlation-chains';
import { responseForChain } from '@/lib/chain-response';

const NONE = 0;
const NO_RESPONSE = 'aucune réponse dédiée';
const EM_DASH = '—';

function chainClass(row: ChainCoverageRow): string {
  if (row.active) return 'chain is-active';
  if (row.severity === 'critical') return 'chain is-critical';
  return 'chain';
}

// Libellé lisible de la criticité (le sens passe par le texte, pas la couleur seule — WCAG).
function severityLabel(row: ChainCoverageRow): string {
  if (row.severity === 'critical') return 'Critique';
  if (row.severity === 'medium') return 'Moyenne';
  return 'Élevée';
}

// Total observé, avec le détail par fenêtre (7/30 j) quand il existe. Tiret si aucune détection.
function countLabel(row: ChainCoverageRow): string {
  if (row.count === NONE) return EM_DASH;
  return `${row.count} (7j ${row.count7d} · 30j ${row.count30d})`;
}

/**
 * Panneau « Chaînes de corrélation XDR ». Sans détections, c'est un inventaire de capacité :
 * les chaînes que le moteur sait dériver (technique, tactique, étape kill-chain, criticité),
 * dans l'ordre de la chaîne d'attaque. Avec les détections d'un tenant, il superpose la
 * couverture OBSERVÉE : le nombre de déclenchements par chaîne (compté sur l'ensemble des
 * techniques de la chaîne) et un marquage « actif ». Le sens passe par le texte (libellés,
 * compteur, badge « Critique »), jamais la couleur seule (WCAG). Source : correlation-chains.json
 * (export du moteur Scale) — aucune dérive possible entre l'affiché et le code de détection.
 */
export function CorrelationChainsPanel({ detections }: { detections?: readonly DetectionItem[] }): ReactElement {
  const rows = buildChainCoverage(detections ?? []);
  const observed = detections !== undefined;
  const activeCount = rows.filter((r) => r.active).length;
  const heading = observed
    ? `Chaînes de corrélation XDR — ${activeCount} active(s) sur ${rows.length}`
    : `Chaînes de corrélation XDR — ${rows.length} couvertes`;
  return (
    <section className="chains-panel" aria-label="Chaînes de corrélation XDR">
      <h2>{heading}</h2>
      <ol className="chains-list">
        {rows.map((c) => (
          <li
            key={c.id}
            className={chainClass(c)}
            title={`${c.techniques.join(', ')} · ${c.tactic}`}
          >
            <span className="chain-stage">{c.tacticLabel}</span>
            <span className="chain-label">{c.label}</span>
            <span className="chain-technique">{c.technique}</span>
            <span className="chain-response" title={responseForChain(c)?.id ?? NO_RESPONSE}>
              {responseForChain(c) === null ? '—' : `→ ${responseForChain(c)?.title}`}
            </span>
            {observed ? (
              <span className="chain-count" title={`7 jours : ${c.count7d} · 30 jours : ${c.count30d}`}>
                {countLabel(c)}
              </span>
            ) : (
              <span className="chain-severity">{severityLabel(c)}</span>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}
