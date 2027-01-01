import { Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { DbService } from '../db/db.service';
import { evaluate, type FindingContext } from './engine';
import {
  summarizePendingApprovals,
  type PendingApproval,
  type PendingApprovalsSummary,
} from './pending-approvals';
import { floorAgeHours, summarizeApprovalSla, type ApprovalSla } from '../dashboard/approval-sla';

export interface PendingApprovalView extends PendingApproval {
  ageHours: number;
}

export interface PendingApprovalsResult {
  items: PendingApprovalView[];
  summary: PendingApprovalsSummary;
  sla: ApprovalSla;
}

export interface RunRow {
  id: string;
  playbook_id: string;
  title: string;
  finding_kind: string;
  finding_ref: string;
  created_at: Date;
}

export interface ActionRow {
  id: string;
  run_id: string;
  action_kind: string;
  description: string;
  risk: string;
  decision: string;
  guard_reason: string | null;
  state: string;
  decided_by: string | null;
  decided_at: Date | null;
}

export interface FindingForRun {
  kind: 'incident' | 'vulnerability';
  ref: string;
  incidentId: string | null;
  ctx: FindingContext;
}

export type DecideStatus = 'ok' | 'replayed' | 'not_found' | 'blocked' | 'already';

const INSERT_RUN =
  `INSERT INTO playbook_run (tenant_id, playbook_id, title, finding_kind, finding_ref, incident_id)
   VALUES ($1, $2, $3, $4, $5, $6) RETURNING id`;
const INSERT_ACTION =
  `INSERT INTO playbook_action (tenant_id, run_id, action_kind, description, risk, decision, guard_reason, state)
   VALUES ($1, $2, $3, $4, $5, $6, $7, 'proposed')`;
const INSERT_AUDIT =
  `INSERT INTO audit_log (tenant_id, actor, action, target, detail) VALUES ($1, $2, $3, $4, $5::jsonb)`;
const PENDING_SQL =
  `SELECT a.id AS "actionId", a.run_id AS "runId", r.playbook_id AS "playbookId",
          r.title AS "runTitle", r.finding_kind AS "findingKind", r.finding_ref AS "findingRef",
          a.action_kind AS "actionKind", a.description, a.risk, a.created_at AS "createdAt"
   FROM playbook_action a
   JOIN playbook_run r ON r.id = a.run_id
   WHERE a.decision = 'needs_approval' AND a.state = 'proposed'
   ORDER BY CASE a.risk WHEN 'high' THEN 0 ELSE 1 END, a.created_at`;

/**
 * Exécution gouvernée des playbooks. L'évaluation (quelles actions, quelle
 * décision) est déterministe (engine.ts) ; ce service PERSISTE le run et ses
 * actions, journalise en audit (append-only), et applique les transitions
 * d'état approuver/rejeter — une action BLOQUÉE ne peut jamais être approuvée.
 */
@Injectable()
export class SoarService {
  constructor(private readonly db: DbService) {}

  /**
   * Crée les runs d'un constat DANS la transaction tenant de l'appelant
   * (ingestion). Les requêtes sont SÉQUENTIELLES (chaînées par reduce) : un
   * PoolClient ne peut exécuter qu'une requête à la fois.
   */
  async persistOnClient(c: PoolClient, tenant: string, finding: FindingForRun): Promise<void> {
    const playbooks = evaluate(finding.ctx);
    await playbooks.reduce<Promise<void>>(async (prev, pb) => {
      await prev;
      const run = await c.query<{ id: string }>(INSERT_RUN, [
        tenant,
        pb.id,
        pb.title,
        finding.kind,
        finding.ref,
        finding.incidentId,
      ]);
      const runId = run.rows[0].id;
      await pb.actions.reduce<Promise<void>>(async (p2, a) => {
        await p2;
        await c.query(INSERT_ACTION, [tenant, runId, a.kind, a.description, a.risk, a.decision, a.guardReason ?? null]);
      }, Promise.resolve());
      await c.query(INSERT_AUDIT, [
        tenant,
        'system:soar',
        'playbook_run_created',
        pb.id,
        JSON.stringify({ run_id: runId, actions: pb.actions.length }),
      ]);
    }, Promise.resolve());
  }

  listRuns(tenant: string): Promise<RunRow[]> {
    return this.db.withTenantRead(tenant, async (c) =>
      (
        await c.query<RunRow>(
          'SELECT id, playbook_id, title, finding_kind, finding_ref, created_at FROM playbook_run ORDER BY created_at DESC',
        )
      ).rows,
    );
  }

  /**
   * File 4-eyes transverse : toutes les actions needs_approval encore proposed,
   * tous runs confondus, jointes a leur run. Tri deterministe (risque high avant
   * low, puis anciennete). Scopee au tenant par RLS (les deux tables sont sous
   * politique). Retourne la liste ET son resume pour la tuile analyste.
   */
  async pendingApprovals(tenant: string): Promise<PendingApprovalsResult> {
    const nowMs = Date.now();
    return this.db.withTenantRead(tenant, async (c) => {
      const res = await c.query<PendingApproval>(PENDING_SQL);
      const rows = res.rows;
      // Age calcule cote serveur (horloge unique) -> pas de derive d'horloge cliente.
      const items = rows.map((r) => ({ ...r, ageHours: floorAgeHours(r.createdAt, nowMs) }));
      const sla = summarizeApprovalSla(rows, nowMs);
      return { items, summary: summarizePendingApprovals(rows), sla };
    });
  }

  async getRun(tenant: string, id: string): Promise<{ run: RunRow; actions: ActionRow[] } | null> {
    return this.db.withTenantRead(tenant, async (c) => {
      const run = await c.query<RunRow>(
        'SELECT id, playbook_id, title, finding_kind, finding_ref, created_at FROM playbook_run WHERE id = $1',
        [id],
      );
      if (run.rows.length === 0) return null;
      const actions = await c.query<ActionRow>(
        'SELECT id, run_id, action_kind, description, risk, decision, guard_reason, state, decided_by, decided_at FROM playbook_action WHERE run_id = $1 ORDER BY created_at',
        [id],
      );
      return { run: run.rows[0], actions: actions.rows };
    });
  }

  async decideAction(
    tenant: string,
    runId: string,
    actionId: string,
    approve: boolean,
    actor: string,
  ): Promise<{ status: DecideStatus; action?: ActionRow }> {
    return this.db.withTenant(tenant, async (c) => {
      const found = await c.query<ActionRow>(
        'SELECT id, run_id, action_kind, description, risk, decision, guard_reason, state, decided_by, decided_at FROM playbook_action WHERE id = $1 AND run_id = $2',
        [actionId, runId],
      );
      if (found.rows.length === 0) return { status: 'not_found' as DecideStatus };
      const row = found.rows[0];
      // Garde persistée : une action bloquée (le code a vérifié) reste inexécutable.
      if (row.decision === 'blocked') return { status: 'blocked' as DecideStatus };

      const newState = approve ? 'approved' : 'rejected';
      // Idempotence par l'état de la ressource : rejouer la MÊME décision renvoie
      // le résultat déjà posé (sans ré-écrire ni ré-auditer) ; une décision
      // OPPOSÉE sur une action déjà décidée est un vrai conflit (409).
      if (row.state !== 'proposed') {
        if (row.state === newState) return { status: 'replayed' as DecideStatus, action: row };
        return { status: 'already' as DecideStatus };
      }
      const updated = await c.query<ActionRow>(
        `UPDATE playbook_action SET state = $1, decided_by = $2, decided_at = now() WHERE id = $3
         RETURNING id, run_id, action_kind, description, risk, decision, guard_reason, state, decided_by, decided_at`,
        [newState, actor, actionId],
      );
      await c.query(INSERT_AUDIT, [
        tenant,
        actor,
        `playbook_action_${newState}`,
        actionId,
        JSON.stringify({ run_id: runId, action_kind: row.action_kind }),
      ]);
      return { status: 'ok' as DecideStatus, action: updated.rows[0] };
    });
  }
}
