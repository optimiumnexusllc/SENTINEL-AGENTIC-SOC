import type { ReactElement } from 'react';
import { buildSparkline } from '@/lib/sparkline';
import type { ReportSnapshotMeta } from '@/lib/types';

const DOT_R = 2.2;
const LAST_DOT_R = 3.4;
const HIT_R = 7; // cible de clic invisible, confortable à la souris
const MIN_POINTS = 2;

type Measured = ReportSnapshotMeta & { score: number };

function hasScore(s: ReportSnapshotMeta): s is Measured {
  return typeof s.score === 'number';
}

function reportHref(period: string): string {
  return `/reports/${period}`;
}

/**
 * Mini-courbe (sparkline) de la note sur les derniers instantanés mensuels. Les
 * instantanés arrivent du plus RÉCENT au plus ancien ; on les retourne pour lire la
 * courbe de gauche (ancien) à droite (récent).
 *
 * Navigable : chaque point renvoie au rapport figé de sa période. Accessibilité : la
 * courbe SVG est purement décorative (`aria-hidden`), et la série + la navigation sont
 * données en texte par une liste de liens réels (focusables au clavier, lus par les
 * lecteurs d'écran) — le sens n'est jamais porté par la couleur ni la position seules.
 */
export function ScoreSparkline({ snapshots }: { snapshots: ReportSnapshotMeta[] }): ReactElement | null {
  const series = snapshots.filter(hasScore).slice().reverse(); // ancien -> récent
  if (series.length < MIN_POINTS) return null;

  const spark = buildSparkline(series.map((s) => s.score));
  const first = series[0];
  const last = series[series.length - 1];
  const lastIndex = series.length - 1;

  return (
    <figure className="sparkline">
      <figcaption>
        Évolution de la note : {first?.score} ({first?.period}) → <strong>{last?.score}</strong> ({last?.period})
      </figcaption>
      <svg
        viewBox={`0 0 ${spark.width} ${spark.height}`}
        width={spark.width}
        height={spark.height}
        aria-hidden="true"
      >
        <polyline points={spark.points} fill="none" stroke="currentColor" strokeWidth="2" />
        {spark.dots.map((d, i) => (
          <a key={series[i]?.period ?? `${d.x}-${d.y}`} href={reportHref(series[i]?.period ?? '')} tabIndex={-1}>
            <circle cx={d.x} cy={d.y} r={i === lastIndex ? LAST_DOT_R : DOT_R} fill="currentColor" />
            <circle cx={d.x} cy={d.y} r={HIT_R} fill="transparent" />
          </a>
        ))}
      </svg>
      <ul className="sparkline-points" aria-label="Notes mensuelles, de la plus ancienne à la plus récente">
        {series.map((s) => (
          <li key={s.period}>
            <a href={reportHref(s.period)} aria-label={`Rapport figé de ${s.period}, note ${s.score}`}>
              {s.period} ({s.score})
            </a>
          </li>
        ))}
      </ul>
    </figure>
  );
}
