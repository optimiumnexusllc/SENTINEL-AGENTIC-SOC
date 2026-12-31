import type { ReactElement } from 'react';
import type { ExecutiveReport } from '@/lib/types';
import { CoverageSummary } from '@/components/CoverageSummary';
import { PostureHistory } from '@/components/PostureHistory';

// Minute ou « non mesuré » quand aucune moyenne n'a d'échantillon (jamais 0 trompeur).
function fmt(m: number | null): string {
  return m === null ? 'non mesuré' : `${m} min`;
}

function BandTable({ rows }: { rows: Record<string, { open: number; overdue: number }> }): ReactElement {
  const keys = Object.keys(rows).sort();
  return (
    <table className="report-table">
      <thead>
        <tr>
          <th>Catégorie</th>
          <th>Ouverts</th>
          <th>En dépassement</th>
        </tr>
      </thead>
      <tbody>
        {keys.map((k) => {
          const cell = rows[k] ?? { open: 0, overdue: 0 };
          return (
            <tr key={k}>
              <td>{k}</td>
              <td>{cell.open}</td>
              <td>{cell.overdue}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/**
 * Rendu du rapport exécutif en document imprimable. Partagé par la page live
 * (`/reports`) et la page d'un instantané figé (`/reports/[period]`) — source unique
 * de rendu, pour qu'un rapport archivé s'affiche exactement comme le rapport courant.
 */
export function ReportDocument({ report, frozenPeriod }: { report: ExecutiveReport; frozenPeriod?: string }): ReactElement {
  const i = report.incidents;
  const v = report.vulnerabilities;
  return (
    <section className="report">
      <header className="report-header">
        <h1>{report.title}</h1>
        <p className="report-meta">
          {frozenPeriod !== undefined && <>Instantané figé {frozenPeriod} · </>}
          Généré le {new Date(report.generated_at).toLocaleString('fr-FR')} · Note{' '}
          <strong>{report.grade}</strong> ({report.score}/100)
        </p>
        <button type="button" className="print-btn" data-print>
          Imprimer / Exporter en PDF
        </button>
      </header>

      <h2>Synthèse</h2>
      <ul className="report-summary">
        {report.summary.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>

      <h2>Posture</h2>
      <p>
        Verdict : <strong>{report.posture.verdict === 'ok' ? 'dans les clous' : 'à traiter'}</strong>
      </p>
      {report.posture.findings.length > 0 && (
        <ul>
          {report.posture.findings.map((f) => (
            <li key={f}>{f}</li>
          ))}
        </ul>
      )}

      <h2>Réponse aux incidents</h2>
      <p>
        MTTA {fmt(i.mtta_minutes)} · MTTR {fmt(i.mttr_minutes)} · {i.resolved} résolu(s) ·{' '}
        {i.awaiting_ack} en attente · {i.ack_overdue} ack en retard · {i.resolution_overdue} résolution(s) en retard ·{' '}
        {i.unassigned_open} non assigné(s)
      </p>
      <BandTable rows={i.by_severity} />

      <h2>Remédiation des vulnérabilités</h2>
      <p>
        MTTR {fmt(v.mttr_minutes)} · {v.open} ouverte(s) · {v.sla_overdue} hors SLA ·{' '}
        {v.unassigned_open} sans responsable
      </p>
      <BandTable rows={v.by_band} />

      <CoverageSummary />

      <PostureHistory events={report.posture_history} />

      <footer className="report-footer">
        <p>SENTINEL-AGENTIC-SOC · Vigie — document cloisonné par tenant (RLS). Chiffres mesurés, reproductibles.</p>
      </footer>

      <script
        // Imprimer sans dépendance : bouton -> window.print(). Progressive enhancement.
        dangerouslySetInnerHTML={{
          __html: "document.querySelector('[data-print]')?.addEventListener('click',function(){window.print()});",
        }}
      />
    </section>
  );
}
