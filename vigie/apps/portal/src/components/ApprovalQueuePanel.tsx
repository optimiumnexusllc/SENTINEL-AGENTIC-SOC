import type { ReactElement } from 'react';
import type { PendingApprovals, PendingApproval, ApprovalSla } from '@/lib/types';

const NONE = 0;
const RISK_HIGH = 'high';

type DecisionAction = (formData: FormData) => Promise<void>;

export interface ApprovalQueuePanelProps {
  approvals: PendingApprovals;
  // L'identité peut-elle décider (rôle responder) ? Sinon la tuile reste en lecture seule —
  // l'API refuserait de toute façon (403), on n'affiche pas un bouton trompeur (CLAUDE.md §3).
  canDecide: boolean;
  approveAction: DecisionAction;
  rejectAction: DecisionAction;
}

function riskLabel(risk: string): string {
  return risk === RISK_HIGH ? 'risque élevé' : 'risque faible';
}

function itemLine(item: PendingApproval): string {
  return `${item.runTitle} · ${item.findingRef} · en attente depuis ${item.ageHours} h`;
}

function slaLine(sla: ApprovalSla): string {
  const oldest = sla.oldestAgeHours ?? NONE;
  const base = `la plus ancienne depuis ${oldest} h`;
  return sla.breaching > NONE ? `${base} · ${sla.breaching} au-delà de ${sla.thresholdHours} h` : base;
}

function isOverdue(item: PendingApproval, sla: ApprovalSla): boolean {
  return item.ageHours >= sla.thresholdHours;
}

function itemClass(item: PendingApproval, sla: ApprovalSla): string {
  const overdue = isOverdue(item, sla) ? ' is-overdue' : '';
  return item.risk === RISK_HIGH ? `approval is-high${overdue}` : `approval${overdue}`;
}

function DecisionForms({ item, approveAction, rejectAction }: {
  item: PendingApproval;
  approveAction: DecisionAction;
  rejectAction: DecisionAction;
}): ReactElement {
  // Derrière un <details> : la décision est délibérée (deux gestes), sans JavaScript.
  return (
    <details className="approval-decide">
      <summary>Décider…</summary>
      <div className="approval-actions">
        <form action={approveAction}>
          <input type="hidden" name="runId" value={item.runId} />
          <input type="hidden" name="actionId" value={item.actionId} />
          <button type="submit">Approuver {item.actionKind}</button>
        </form>
        <form action={rejectAction}>
          <input type="hidden" name="runId" value={item.runId} />
          <input type="hidden" name="actionId" value={item.actionId} />
          <button type="submit" className="btn-reject">Rejeter</button>
        </form>
      </div>
    </details>
  );
}

/**
 * Tuile « File d'approbation 4-eyes » — vue analyste TRANSVERSE des actions à effet en
 * attente, tous runs confondus, même source que l'endpoint pending-approvals et que les
 * routes approve/reject. L'âge et le SLA viennent du SERVEUR (horloge unique). Les actions
 * au-delà du seuil sont marquées « hors délai » EN TOUTES LETTRES (WCAG). La tuile est
 * désormais ACTIONNABLE pour le rôle responder : approuver/rejeter relaie vers les routes
 * existantes (validation, rôle et audit côté API) — l'IA propose, l'humain décide, le code
 * vérifie. En lecture seule sinon : aucun bouton trompeur. File vide = confirmation explicite.
 */
export function ApprovalQueuePanel({ approvals, canDecide, approveAction, rejectAction }: ApprovalQueuePanelProps): ReactElement {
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
          {!canDecide && (
            <p className="approvals-readonly" role="note">
              Lecture seule : le rôle « responder » est requis pour approuver ou rejeter.
            </p>
          )}
          <ol className="approvals-list">
            {items.map((item) => (
              <li key={item.actionId} className={itemClass(item, sla)} title={itemLine(item)}>
                <span className="approval-kind">{item.actionKind}</span>
                <span className="approval-risk">{riskLabel(item.risk)}</span>
                {isOverdue(item, sla) && <span className="approval-overdue">hors délai</span>}
                <span className="approval-detail">{itemLine(item)}</span>
                {canDecide && (
                  <DecisionForms item={item} approveAction={approveAction} rejectAction={rejectAction} />
                )}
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
