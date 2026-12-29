import type { ReactElement } from 'react';
import type { ReportSnapshotMeta } from '@/lib/types';

/**
 * Historique des instantanés mensuels du rapport exécutif : la trajectoire de la note
 * A→F mois après mois. Chaque ligne mène au rapport figé de la période. Donne au
 * client la mémoire de sa posture (pas seulement l'instant présent), infalsifiable.
 */
export function ReportHistoryPanel({ snapshots }: { snapshots: ReportSnapshotMeta[] }): ReactElement {
  return (
    <section className="report-history" aria-label="Historique des rapports mensuels">
      <h2>Historique mensuel</h2>
      {snapshots.length === 0 && <p>Aucun instantané mensuel pour le moment.</p>}
      {snapshots.length > 0 && (
        <table className="report-table">
          <thead>
            <tr>
              <th>Période</th>
              <th>Note</th>
              <th>Gelé le</th>
              <th>Rapport</th>
            </tr>
          </thead>
          <tbody>
            {snapshots.map((s) => (
              <tr key={s.period}>
                <td>{s.period}</td>
                <td>{s.grade ?? '—'}</td>
                <td>{new Date(s.generated_at).toLocaleDateString('fr-FR')}</td>
                <td>
                  <a href={`/reports/${s.period}`}>Voir le rapport figé</a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
