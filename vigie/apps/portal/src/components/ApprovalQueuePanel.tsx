import type { ReactElement } from 'react';
import type { PendingApprovals, PendingApproval, ApprovalSla } from '@/lib/types';

const NONE = 0;
const RISK_HIGH = 'high';

function riskLabel(risk: string): string {
  return risk === RISK_HIGH ? 'risque élevé' : 'risque faible';
}

function itemLine(item: PendingApproval): string {
  return `${item.runTitle} · ${item.findingRef} · en attente depuis ${item.ageHours} h`;
}

function slaLine(sla: ApprovalSla): string {
  const oldest = sla.oldestAgeHours ?? NONE;
  const base = `la plus ancienne depuis ${oldest} h`;
  return sla.breaching > NONE
    ? `${base} · ${sla.breaching} au-delà de ${sla.thresholdHours} h`
    : base;
}

function isOverdue(item: PendingApproval, sla: ApprovalSla): boolean {
  return item.ageHours >= sla.thresholdHours;
}

function itemClass(item: PendingApproval, sla: ApprovalSla): string {
  const overdue = isOverdue(item, sla) ? ' is-overdue' : '';
  return item.risk === RISK_HIGH ? `approval is-high${overdue}` : `approval${overdue}`;
}

/**
 * Tuile « File d'approbation 4-eyes » — vue analyste TRANSVERSE des actions à
 * effet en attente (décision déterministe needs_approval, encore proposed), tous
 * runs confondus, même source que l'endpoint pending-approvals et que les routes
 * approve/reject. L'âge de chaque action et le SLA viennent du SERVEUR (horloge
 * unique, pas de dérive d'horloge cliente) — la même mesure que la ligne
 * « Gouvernance » du rapport. Les actions au-delà du seuil sont marquées « hors
 * délai » EN TOUTES LETTRES (jamais la couleur seule — WCAG). File vide =
 * confirmation EXPLICITE, pas un masquage. Aucune action déclenchée ici : la
 * tuile informe, la décision reste sur la route dédiée.
 */
export function ApprovalQueuePanel({ approvals }: { approvals: PendingApprovals }): ReactElement {
  const { items, summary, sla } = approvals;
  const waiting = summary.total > NONE;
  return (
    <section className="approvals-panel" aria-label="File d’approbation 4-eyes">
      <h2>File d’approbation 4-eyes — {summary.total}</h2>
      {waiting ? (
        <>
          <p className="approvals-summary">
            {summary.highRisk} à risque élevé · {summary.lowRisk} à risque faible · {slaLine(sla)}
          </p>
          <ol className="approvals-list">
            {items.map((item) => (
              <li key={item.actionId} className={itemClass(item, sla)} title={itemLine(item)}>
                <span className="approval-kind">{item.actionKind}</span>
                <span className="approval-risk">{riskLabel(item.risk)}</span>
                {isOverdue(item, sla) && <span className="approval-overdue">hors délai</span>}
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
