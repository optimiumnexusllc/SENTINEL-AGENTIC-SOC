/**
 * TENDANCE de la note de sécurité : compare le score courant au score du dernier
 * instantané mensuel scellé. Pur et déterministe. Honnête : sans instantané de
 * référence, la direction est `none` et l'écart `null` (jamais un 0 trompeur).
 */
export type TrendDirection = 'up' | 'down' | 'flat' | 'none';

export interface ScoreTrend {
  readonly current_score: number;
  readonly previous_score: number | null; // null = aucun instantané de référence
  readonly previous_period: string | null;
  readonly delta: number | null; // current - previous, ou null si pas de référence
  readonly direction: TrendDirection;
}

export function buildScoreTrend(
  currentScore: number,
  previousScore: number | null,
  previousPeriod: string | null,
): ScoreTrend {
  if (previousScore === null) {
    return { current_score: currentScore, previous_score: null, previous_period: null, delta: null, direction: 'none' };
  }
  const delta = currentScore - previousScore;
  return { current_score: currentScore, previous_score: previousScore, previous_period: previousPeriod, delta, direction: directionOf(delta) };
}

function directionOf(delta: number): TrendDirection {
  if (delta > 0) return 'up';
  if (delta < 0) return 'down';
  return 'flat';
}
