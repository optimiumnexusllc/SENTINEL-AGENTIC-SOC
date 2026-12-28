import type { ReactElement } from 'react';
import { getDashboardSummary, getWorklist, getScorecard } from '@/lib/api';
import { getAccessToken } from '@/lib/session';
import { KpiTiles } from '@/components/KpiTiles';
import { WorklistPanel } from '@/components/WorklistPanel';
import { ScorecardBadge } from '@/components/ScorecardBadge';
import type { Worklist, Scorecard } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function HomePage(): Promise<ReactElement> {
  const token = await getAccessToken();
  if (!token) {
    return (
      <section>
        <h1>Portail Vigie</h1>
        <p>Supervision SOC multi-tenant : vulnérabilités priorisées, incidents, conformité et réponse.</p>
        <p role="status">Connexion requise pour afficher votre tableau de bord.</p>
        <p>
          <a href="/api/auth/signin?callbackUrl=/">Se connecter</a>
        </p>
      </section>
    );
  }
  const summary = await getDashboardSummary(token);
  const posture = summary.posture;
  const degraded = posture.verdict === 'degraded';
  // La worklist concrétise le verdict : on ne la charge que si la posture dégrade.
  const worklist: Worklist | null = degraded ? await getWorklist(token) : null;
  // La scorecard est indicative : si elle échoue, le tableau de bord reste utilisable.
  const safeScorecard = async (): Promise<Scorecard | null> => {
    try {
      return await getScorecard(token);
    } catch {
      return null;
    }
  };
  const scorecard = await safeScorecard();
  return (
    <section>
      <h1>Tableau de bord</h1>
      {scorecard && <ScorecardBadge scorecard={scorecard} />}
      <p>
        <a href="/reports">Rapport exécutif (imprimable / PDF) →</a>
      </p>
      <p role="status" className={degraded ? 'banner banner-warn' : 'banner banner-ok'}>
        Posture : {degraded ? 'à traiter' : 'dans les clous'}
        {degraded && ` — ${posture.findings.join(' · ')}`}
      </p>
      {worklist && <WorklistPanel worklist={worklist} />}
      <KpiTiles summary={summary} />
    </section>
  );
}
