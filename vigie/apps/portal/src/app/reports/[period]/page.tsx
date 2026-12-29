import type { ReactElement } from 'react';
import { getReportSnapshot } from '@/lib/api';
import { getAccessToken } from '@/lib/session';
import { ReportDocument } from '@/components/ReportDocument';

export const dynamic = 'force-dynamic';

/** Rapport exécutif FIGÉ d'un mois (instantané immuable). Rendu identique au live. */
export default async function FrozenReportPage({
  params,
}: {
  params: Promise<{ period: string }>;
}): Promise<ReactElement> {
  const { period } = await params;
  const token = await getAccessToken();
  if (!token) {
    return (
      <section>
        <h1>Rapport exécutif figé</h1>
        <p role="status">Connexion requise.</p>
        <p>
          <a href={`/api/auth/signin?callbackUrl=/reports/${period}`}>Se connecter</a>
        </p>
      </section>
    );
  }
  const report = await getReportSnapshot(token, period);
  if (report === null) {
    return (
      <section>
        <h1>Rapport exécutif figé</h1>
        <p role="status">Aucun instantané pour la période {period}.</p>
        <p>
          <a href="/reports">← Retour au rapport courant</a>
        </p>
      </section>
    );
  }
  return (
    <>
      <p>
        <a href="/reports">← Rapport courant et historique</a>
      </p>
      <ReportDocument report={report} frozenPeriod={period} />
    </>
  );
}
