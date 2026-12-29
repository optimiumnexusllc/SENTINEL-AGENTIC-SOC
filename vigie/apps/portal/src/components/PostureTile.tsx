import type { ReactElement } from 'react';
import type { Scorecard, ScoreTrend, ReportSnapshotMeta } from '@/lib/types';
import { TrendBadge } from '@/components/TrendBadge';
import { ScoreSparkline } from '@/components/ScoreSparkline';

const GOOD_GRADES: readonly string[] = ['A', 'B'];

/**
 * Tuile de posture : regroupe en UN bloc la note globale (A→F + score/100), sa
 * tendance (▲/▼/▬ vs le dernier instantané mensuel) et la mini-courbe navigable des
 * instantanés. Vue « d'un coup d'œil » : l'instant, la trajectoire récente et le lien
 * vers chaque rapport figé. Le sens passe par le texte, jamais la couleur seule (WCAG).
 */
export function PostureTile({
  scorecard,
  trend,
  snapshots,
}: {
  scorecard: Scorecard;
  trend?: ScoreTrend | null;
  snapshots?: readonly ReportSnapshotMeta[];
}): ReactElement {
  const healthy = GOOD_GRADES.includes(scorecard.grade);
  const showTrend = trend != null && trend.direction !== 'none';
  return (
    <section className="posture-tile" aria-label="Posture de sécurité">
      <div className={healthy ? 'banner banner-ok' : 'banner banner-warn'} role="status">
        <strong>Note {scorecard.grade}</strong> · score {scorecard.score}/100
        {' '}— posture de sécurité (réponse incidents &amp; remédiation)
      </div>
      {showTrend && <TrendBadge trend={trend} />}
      {snapshots !== undefined && <ScoreSparkline snapshots={[...snapshots]} />}
    </section>
  );
}
