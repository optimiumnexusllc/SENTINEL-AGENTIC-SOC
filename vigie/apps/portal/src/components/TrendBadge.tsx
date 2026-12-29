import type { ReactElement } from 'react';
import type { ScoreTrend } from '@/lib/types';

// Flèche + libellé par direction. Le SENS passe par le texte (jamais la couleur seule).
const ARROW: Record<ScoreTrend['direction'], string> = { up: '▲', down: '▼', flat: '▬', none: '–' };
const LABEL: Record<ScoreTrend['direction'], string> = {
  up: 'en hausse',
  down: 'en baisse',
  flat: 'stable',
  none: 'pas de référence',
};

function deltaText(trend: ScoreTrend): string {
  if (trend.delta === null) return 'aucun instantané mensuel pour comparer';
  const sign = trend.delta > 0 ? '+' : '';
  const ref = trend.previous_period !== null ? ` vs ${trend.previous_period}` : '';
  return `${sign}${trend.delta} pt${Math.abs(trend.delta) > 1 ? 's' : ''}${ref} (réf. ${trend.previous_score})`;
}

/**
 * Badge de tendance de la note : direction (▲/▼/▬) et écart par rapport au dernier
 * instantané mensuel scellé. Donne au client la trajectoire, pas seulement l'instant.
 */
export function TrendBadge({ trend }: { trend: ScoreTrend }): ReactElement {
  return (
    <p className={`trend-badge trend-${trend.direction}`} aria-label={`Tendance de la note : ${LABEL[trend.direction]}`}>
      <span aria-hidden="true">{ARROW[trend.direction]}</span> Note {trend.current_score}/100 ·{' '}
      <strong>{LABEL[trend.direction]}</strong> — {deltaText(trend)}
    </p>
  );
}
