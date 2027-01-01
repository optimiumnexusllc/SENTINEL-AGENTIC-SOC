import type { ReactElement } from 'react';
import type { AttackBreadth, MultiStageCampaign } from '@/lib/types';

const NONE = 0;

function campaignLine(c: MultiStageCampaign): string {
  const span = c.span_days === null ? '' : ` · sur ${c.span_days} j`;
  return `${c.stageCount} techniques distinctes${span} · ${c.count} signaux`;
}

/**
 * Tuile « Campagnes multi-techniques » — LARGEUR d'attaque, complément des campagnes
 * persistantes (durée). Pour chaque entité (IP source), le nombre de techniques ATT&CK
 * distinctes qui la visent ; une entité frappée par ≥ 3 techniques est une campagne
 * multi-techniques. Même source SENTINEL et même contrôle déterministe que l'endpoint
 * attack-breadth — analogue plateforme de kill_chain_progression du moteur Scale.
 * Ne rend rien si aucune campagne (pas de bruit ; la tuile n'apparaît pas à vide).
 */
export function MultiStageCampaignsPanel({ breadth }: { breadth: AttackBreadth }): ReactElement | null {
  if (breadth.count === NONE) return null;
  return (
    <section className="breadth-panel" aria-label="Campagnes multi-techniques par entité">
      <h2>Campagnes multi-techniques — {breadth.count}</h2>
      <ol className="breadth-list">
        {breadth.campaigns.map((c) => (
          <li key={c.entity} className="breadth-campaign" title={campaignLine(c)}>
            <span className="breadth-entity">{c.entity}</span>
            <span className="breadth-detail">{campaignLine(c)}</span>
            <span className="breadth-techniques">{c.techniques.join(' · ')}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}
