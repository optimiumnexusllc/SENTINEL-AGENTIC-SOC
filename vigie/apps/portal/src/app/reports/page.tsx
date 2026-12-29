import type { ReactElement } from 'react';
import { getExecutiveReport, getReportSnapshots } from '@/lib/api';
import { getAccessToken } from '@/lib/session';
import { ReportDocument } from '@/components/ReportDocument';
import { ReportHistoryPanel } from '@/components/ReportHistoryPanel';
import type { ExecutiveReport, ReportSnapshotMeta } from '@/lib/types';

export const dynamic = 'force-dynamic';

export default async function ReportPage(): Promise<ReactElement> {
  const token = await getAccessToken();
  if (!token) {
    return (
      <section>
        <h1>Rapport exécutif</h1>
        <p role="status">Connexion requise.</p>
        <p>
          <a href="/api/auth/signin?callbackUrl=/reports">Se connecter</a>
        </p>
      </section>
    );
  }
  const report: ExecutiveReport = await getExecutiveReport(token);
  // L'historique est indicatif : s'il échoue, le rapport live reste affiché.
  const safeSnapshots = async (): Promise<ReportSnapshotMeta[]> => {
    try {
      return await getReportSnapshots(token);
    } catch {
      return [];
    }
  };
  const snapshots = await safeSnapshots();
  return (
    <>
      <ReportDocument report={report} />
      {snapshots.length > 0 && <ReportHistoryPanel snapshots={snapshots} />}
    </>
  );
}
