import type { ReactElement } from 'react';
import type { Scorecard, ScoreTrend, ReportSnapshotMeta, NetworkPosture } from '@/lib/types';
import { TrendBadge } from '@/components/TrendBadge';
import { ScoreSparkline } from '@/components/ScoreSparkline';
import { describeNetworkPosture } from '@/lib/network-posture';

const GOOD_GRADES: readonly string[] = ['A', 'B'];

/**
 * Tuile de posture : regroupe en UN bloc la note globale (A→F + score/100), sa
 * tendance (▲/▼/▬ vs le dernier instantané mensuel), la mini-courbe navigable des
 * instantanés, et — quand la plateforme la remonte — la posture réseau (surface
 * d'administration ouverte/restreinte). Vue « d'un coup d'œil » : l'instant, la
 * trajectoire récente, le lien vers chaque rapport figé et l'exposition réseau. Le
 * sens passe par le texte, jamais la couleur seule (WCAG).
 */
export function PostureTile({
  scorecard,
  trend,
  snapshots,
  network,
}: {
  scorecard: Scorecard;
  trend?: ScoreTrend | null;
  snapshots?: readonly ReportSnapshotMeta[];
  network?: NetworkPosture | null;
}): ReactElement {
  const healthy = GOOD_GRADES.includes(scorecard.grade);
  const showTrend = trend != null && trend.direction !== 'none';
  const net = network != null ? describeNetworkPosture(network) : null;
  return (
    <section className="posture-tile" aria-label="Posture de sécurité">
      <div className={healthy ? 'banner banner-ok' : 'banner banner-warn'} role="status">
        <strong>Note {scorecard.grade}</strong> · score {scorecard.score}/100
        {' '}— posture de sécurité (réponse incidents &amp; remédiation)
      </div>
      {showTrend && <TrendBadge trend={trend} />}
      {snapshots !== undefined && <ScoreSparkline snapshots={[...snapshots]} />}
      {net !== null && (
        <p className={`network-posture network-posture-${net.tone}`} aria-label="Posture réseau">
          <strong>{net.label}</strong>
          {' '}— {net.detail}
        </p>
      )}
    </section>
  );
}
