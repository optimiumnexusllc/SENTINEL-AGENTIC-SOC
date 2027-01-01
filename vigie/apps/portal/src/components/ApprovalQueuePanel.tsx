import type { ReactElement } from 'react';
import type { PendingApprovals, PendingApproval } from '@/lib/types';

const NONE = 0;
const RISK_HIGH = 'high';

function formatWhen(iso: string): string {
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? iso : parsed.toLocaleString('fr-FR');
}

function riskLabel(risk: string): string {
  return risk === RISK_HIGH ? 'risque élevé' : 'risque faible';
}

function itemLine(item: PendingApproval): string {
  return `${item.runTitle} · ${item.findingRef} · ${formatWhen(item.createdAt)}`;
}

/**
 * Tuile « File d'approbation 4-eyes » — vue analyste TRANSVERSE des actions à
 * effet en attente (décision déterministe needs_approval, encore proposed), tous
 * runs confondus, même source que l'endpoint pending-approvals et que les routes
 * approve/reject. Le sens passe par le texte (libellé de risque écrit, jamais la
 * couleur seule — WCAG). File vide = confirmation EXPLICITE, pas un masquage :
 * l'analyste veut savoir que rien n'attend autant que l'inverse. Aucune action
 * déclenchée ici : la tuile informe, la décision reste sur la route dédiée.
 */
export function ApprovalQueuePanel({ approvals }: { approvals: PendingApprovals }): ReactElement {
  const { items, summary } = approvals;
  const waiting = summary.total > NONE;
  return (
    <section className="approvals-panel" aria-label="File d’approbation 4-eyes">
      <h2>File d’approbation 4-eyes — {summary.total}</h2>
      {waiting ? (
        <>
          <p className="approvals-summary">
            {summary.highRisk} à risque élevé · {summary.lowRisk} à risque faible
          </p>
          <ol className="approvals-list">
            {items.map((item) => (
              <li
                key={item.actionId}
                className={item.risk === RISK_HIGH ? 'approval is-high' : 'approval'}
                title={itemLine(item)}
              >
                <span className="approval-kind">{item.actionKind}</span>
                <span className="approval-risk">{riskLabel(item.risk)}</span>
                <span className="approval-detail">{itemLine(item)}</span>
              </li>
            ))}
          </ol>
        </>
      ) : (
        <p className="approvals-empty">Aucune action à effet en attente d’approbation.</p>
      )}
    </section>
  );
}
