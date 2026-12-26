import type { ReactElement } from 'react';
import { getDashboardSummary } from '@/lib/api';
import { getAccessToken } from '@/lib/session';
import { KpiTiles } from '@/components/KpiTiles';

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
  return (
    <section>
      <h1>Tableau de bord</h1>
      <p role="status" className={degraded ? 'banner banner-warn' : 'banner banner-ok'}>
        Posture : {degraded ? 'à traiter' : 'dans les clous'}
        {degraded && ` — ${posture.findings.join(' · ')}`}
      </p>
      <KpiTiles summary={summary} />
    </section>
  );
}
