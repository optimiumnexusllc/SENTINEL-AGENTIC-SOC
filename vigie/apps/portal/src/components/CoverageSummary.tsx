import type { ReactElement } from 'react';
import { listCorrelationChains } from '@/lib/correlation-chains';
import { responseForChain } from '@/lib/chain-response';

const DASH = '—';

/**
 * Tableau de couverture « détection → réponse » pour le rapport exécutif : les chaînes de
 * corrélation que le moteur sait détecter, chacune avec son étape de la kill-chain, sa
 * technique MITRE et son playbook de réponse SOAR associé. Capacité (indépendante du tenant),
 * destinée au niveau direction / autorité. Source unique : correlation-chains.json (export du
 * moteur Scale) + soar-catalog.json (miroir vérifié du moteur SOAR). Imprimable.
 */
export function CoverageSummary(): ReactElement {
  const chains = listCorrelationChains();
  const withResponse = chains.filter((c) => responseForChain(c) !== null).length;
  return (
    <section className="coverage-summary" aria-label="Couverture détection vers réponse">
      <h2>Couverture détection → réponse</h2>
      <p>
        {chains.length} chaînes de corrélation couvertes, dont <strong>{withResponse}</strong> dotées
        d’une réponse orchestrée (SOAR). Toute action à effet reste soumise à approbation humaine.
      </p>
      <table className="coverage-table">
        <thead>
          <tr>
            <th scope="col">Étape (kill-chain)</th>
            <th scope="col">Motif détecté</th>
            <th scope="col">Technique</th>
            <th scope="col">Réponse SOAR</th>
          </tr>
        </thead>
        <tbody>
          {chains.map((c) => {
            const response = responseForChain(c);
            return (
              <tr key={c.id}>
                <td>{c.tacticLabel}</td>
                <td>{c.label}</td>
                <td className="mono">{c.technique}</td>
                <td>{response === null ? DASH : response.title}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </section>
  );
}
