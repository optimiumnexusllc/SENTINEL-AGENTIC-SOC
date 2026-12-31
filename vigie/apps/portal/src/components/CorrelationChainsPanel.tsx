import type { ReactElement } from 'react';
import { listCorrelationChains } from '@/lib/correlation-chains';

/**
 * Panneau « Chaînes de corrélation XDR » : inventaire de capacité. Il liste les chaînes que
 * le moteur sait dériver (technique, tactique, étape de la kill-chain, criticité), dans
 * l'ordre de la chaîne d'attaque. Le sens passe par le texte (libellés + badge « Critique »
 * explicite), jamais la couleur seule (WCAG). Source : correlation-chains.json (export du
 * moteur Scale), donc aucune dérive possible entre l'affiché et le code de détection.
 */
export function CorrelationChainsPanel(): ReactElement {
  const chains = listCorrelationChains();
  return (
    <section className="chains-panel" aria-label="Chaînes de corrélation XDR">
      <h2>Chaînes de corrélation XDR — {chains.length} couvertes</h2>
      <ol className="chains-list">
        {chains.map((c) => (
          <li key={c.id} className={c.severity === 'critical' ? 'chain is-critical' : 'chain'}>
            <span className="chain-stage">{c.tacticLabel}</span>
            <span className="chain-label">{c.label}</span>
            <span className="chain-technique" title={`${c.technique} · ${c.tactic}`}>{c.technique}</span>
            <span className="chain-severity">{c.severity === 'critical' ? 'Critique' : 'Élevée'}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
