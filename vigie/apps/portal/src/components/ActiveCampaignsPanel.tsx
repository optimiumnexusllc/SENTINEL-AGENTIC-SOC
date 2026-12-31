import type { ReactElement } from 'react';
import type { AttackPersistence, PersistentChain } from '@/lib/types';

const NONE = 0;

function formatDate(iso: string): string {
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? iso : parsed.toLocaleString('fr-FR');
}

function chainLine(chain: PersistentChain): string {
  return `${chain.span_days} j · ${chain.count} détection(s) · dernière ${formatDate(chain.last_seen)}`;
}

/**
 * Tuile « Campagnes d'attaque actives » — vue analyste des chaînes PERSISTANTES
 * (technique ATT&CK soutenue ≥ 24 h et encore active, cf. API attack-persistence, même
 * source que la pénalité de scorecard). Chaque ligne porte la technique, la durée couverte,
 * le nombre de détections et la dernière vue — le sens passe par le texte, jamais la couleur
 * seule (WCAG). État vide EXPLICITE (confirmation rassurante), pas masqué : un analyste veut
 * savoir qu'aucune campagne ne court, autant que l'inverse.
 */
export function ActiveCampaignsPanel({ persistence }: { persistence: AttackPersistence }): ReactElement {
  const active = persistence.count > NONE;
  return (
    <section className="campaigns-panel" aria-label="Campagnes d’attaque actives">
      <h2>Campagnes d’attaque actives — {persistence.count}</h2>
      {active ? (
        <ol className="campaigns-list">
          {persistence.chains.map((chain) => (
            <li key={chain.technique} className="campaign is-persistent" title={chainLine(chain)}>
              <span className="campaign-technique">{chain.technique}</span>
              <span className="campaign-detail">{chainLine(chain)}</span>
            </li>
          ))}
        </ol>
      ) : (
        <p className="campaigns-empty">Aucune campagne d’attaque persistante active.</p>
      )}
    </section>
  );
}
