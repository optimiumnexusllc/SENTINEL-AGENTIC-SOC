/**
 * Calcul d'une sparkline (mini-courbe) à partir d'une série de notes. Pur et
 * déterministe : transforme des scores en points SVG. Les scores sont donnés du plus
 * ANCIEN au plus RÉCENT (lecture de gauche à droite). Aucune valeur inventée : une
 * série vide rend `points` vide.
 */
const DEFAULT_WIDTH = 240;
const DEFAULT_HEIGHT = 48;
const PADDING = 4;
const HALF = 2;
const SINGLE = 1;

export interface Sparkline {
  readonly points: string; // attribut `points` d'un <polyline>
  readonly dots: readonly { x: number; y: number }[];
  readonly width: number;
  readonly height: number;
  readonly last: { x: number; y: number } | null; // dernier point (à mettre en évidence)
}

export function buildSparkline(
  scores: readonly number[],
  width: number = DEFAULT_WIDTH,
  height: number = DEFAULT_HEIGHT,
): Sparkline {
  const n = scores.length;
  if (n === 0) return { points: '', dots: [], width, height, last: null };

  const min = Math.min(...scores);
  const max = Math.max(...scores);
  const span = max - min;
  const innerW = width - PADDING * HALF;
  const innerH = height - PADDING * HALF;

  const dots = scores.map((s, i) => {
    const x = n === SINGLE ? width / HALF : PADDING + (innerW * i) / (n - SINGLE);
    // Score élevé -> haut de l'écran (y petit). Série plate -> ligne médiane.
    const y = span === 0 ? height / HALF : PADDING + innerH * (1 - (s - min) / span);
    return { x: round(x), y: round(y) };
  });

  return {
    points: dots.map((d) => `${d.x},${d.y}`).join(' '),
    dots,
    width,
    height,
    last: dots[dots.length - SINGLE] ?? null,
  };
}

const ROUND = 100;
function round(v: number): number {
  return Math.round(v * ROUND) / ROUND;
}
