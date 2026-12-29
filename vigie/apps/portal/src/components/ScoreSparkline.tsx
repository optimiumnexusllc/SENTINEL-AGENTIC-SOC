import type { ReactElement } from 'react';
import { buildSparkline } from '@/lib/sparkline';
import type { ReportSnapshotMeta } from '@/lib/types';

const DOT_R = 2.2;
const LAST_DOT_R = 3.4;
const MIN_POINTS = 2;

/**
 * Mini-courbe (sparkline) de la note sur les derniers instantanés mensuels. Les
 * instantanés arrivent du plus RÉCENT au plus ancien ; on les retourne pour lire la
 * courbe de gauche (ancien) à droite (récent). Accessibilité : la série est aussi
 * donnée en texte (la courbe est décorative, `aria-hidden`), jamais la couleur seule.
 */
export function ScoreSparkline({ snapshots }: { snapshots: ReportSnapshotMeta[] }): ReactElement | null {
  const series = snapshots
    .filter((s): s is ReportSnapshotMeta & { score: number } => typeof s.score === 'number')
    .slice()
    .reverse(); // ancien -> récent
  if (series.length < MIN_POINTS) return null;

  const spark = buildSparkline(series.map((s) => s.score));
  const textual = series.map((s) => `${s.period} : ${s.score}`).join(', ');
  const first = series[0];
  const last = series[series.length - 1];

  return (
    <figure className="sparkline">
      <figcaption>
        Évolution de la note : {first?.score} ({first?.period}) → <strong>{last?.score}</strong> ({last?.period})
      </figcaption>
      <svg
        viewBox={`0 0 ${spark.width} ${spark.height}`}
        width={spark.width}
        height={spark.height}
        role="img"
        aria-label={`Courbe de la note mensuelle : ${textual}`}
      >
        <polyline points={spark.points} fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true" />
        {spark.dots.map((d) => (
          <circle key={`${d.x}-${d.y}`} cx={d.x} cy={d.y} r={DOT_R} fill="currentColor" aria-hidden="true" />
        ))}
        {spark.last !== null && (
          <circle cx={spark.last.x} cy={spark.last.y} r={LAST_DOT_R} fill="currentColor" aria-hidden="true" />
        )}
      </svg>
    </figure>
  );
}
