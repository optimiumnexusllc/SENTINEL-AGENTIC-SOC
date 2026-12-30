'use client';

import { useState, type ReactElement } from 'react';
import type { BreachNature, Incident, PendingDeadline } from '@/lib/types';
import { IncidentsTable } from '@/components/IncidentsTable';

type NatureFilter = 'all' | 'confidentiality' | 'availability' | 'integrity';

const NATURE_LABELS: Record<NatureFilter, string> = {
  all: 'Toutes',
  confidentiality: 'Confidentialité',
  availability: 'Disponibilité',
  integrity: 'Intégrité',
};

// Natures concrètes, dans l'ordre d'affichage des filtres.
const NATURES: readonly Exclude<NatureFilter, 'all'>[] = ['confidentiality', 'availability', 'integrity'];

/**
 * Compte les incidents par nature d'atteinte. Pur, déterministe : opère sur les données
 * réelles déjà chargées, n'invente aucun incident.
 */
export function natureCounts(items: readonly Incident[]): Record<Exclude<NatureFilter, 'all'>, number> {
  const empty = { confidentiality: 0, availability: 0, integrity: 0 };
  return items.reduce((acc, i) => {
    const nature: BreachNature = i.breach_nature;
    if (nature === null) return acc;
    return { ...acc, [nature]: acc[nature] + 1 };
  }, empty);
}

function matchesFilter(incident: Incident, filter: NatureFilter): boolean {
  if (filter === 'all') return true;
  return incident.breach_nature === filter;
}

/**
 * Explorateur d'incidents : barre de filtres par nature d'atteinte (avec compteurs) au-dessus
 * de la table. Filtre les lignes déjà chargées côté client — aucune requête supplémentaire.
 * Chaque filtre est un bouton accessible (aria-pressed), le sens étant porté par le libellé.
 */
export function IncidentsExplorer({
  items,
  canAck = false,
  deadlines,
}: {
  items: readonly Incident[];
  canAck?: boolean;
  deadlines?: ReadonlyMap<string, PendingDeadline>;
}): ReactElement {
  const [filter, setFilter] = useState<NatureFilter>('all');
  const counts = natureCounts(items);
  const shown = items.filter((i) => matchesFilter(i, filter));
  // On n'offre un filtre de nature que s'il existe au moins un incident de cette nature.
  const available = NATURES.filter((n) => counts[n] > 0);

  return (
    <div>
      <div className="nature-filter" role="group" aria-label="Filtrer par nature d'atteinte">
        <button
          type="button"
          aria-pressed={filter === 'all'}
          className={filter === 'all' ? 'is-active' : ''}
          onClick={() => setFilter('all')}
        >
          {NATURE_LABELS.all} ({items.length})
        </button>
        {available.map((n) => (
          <button
            type="button"
            key={n}
            aria-pressed={filter === n}
            className={filter === n ? 'is-active' : ''}
            onClick={() => setFilter(n)}
          >
            {NATURE_LABELS[n]} ({counts[n]})
          </button>
        ))}
      </div>
      <IncidentsTable items={shown} canAck={canAck} deadlines={deadlines} />
    </div>
  );
}
