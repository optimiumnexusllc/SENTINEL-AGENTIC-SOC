/**
 * File d'approbation 4-eyes -- resume DETERMINISTE, transverse a tous les runs.
 *
 * Une action a effet n'est executable qu'apres une decision humaine quand la
 * garde deterministe (engine.ts) a classe sa decision en needs_approval. Ce
 * module ne DECIDE rien : il resume ce qui attend, pour que l'analyste voie la
 * charge d'un coup (total, par risque, par playbook) au lieu d'ouvrir chaque
 * run. Pur et sans I/O -> testable sans base.
 */

export interface PendingApproval {
  readonly actionId: string;
  readonly runId: string;
  readonly playbookId: string;
  readonly runTitle: string;
  readonly findingKind: string;
  readonly findingRef: string;
  readonly actionKind: string;
  readonly description: string;
  readonly risk: string;
  readonly createdAt: Date;
}

export interface PlaybookBucket {
  readonly playbookId: string;
  readonly title: string;
  readonly count: number;
}

export interface PendingApprovalsSummary {
  readonly total: number;
  readonly highRisk: number;
  readonly lowRisk: number;
  readonly byPlaybook: readonly PlaybookBucket[];
}

const RISK_HIGH = 'high';
const RISK_LOW = 'low';

function bucketFor(rows: readonly PendingApproval[], playbookId: string): PlaybookBucket {
  const group = rows.filter((r) => r.playbookId === playbookId);
  const title = group.length > 0 ? group[0].runTitle : playbookId;
  return { playbookId, title, count: group.length };
}

function buildPlaybookBuckets(rows: readonly PendingApproval[]): readonly PlaybookBucket[] {
  const ids = [...new Set(rows.map((r) => r.playbookId))];
  return ids.map((id) => bucketFor(rows, id)).sort((a, b) => b.count - a.count);
}

/** Resume la file : total, decomposition par risque, et regroupement par playbook. */
export function summarizePendingApprovals(rows: readonly PendingApproval[]): PendingApprovalsSummary {
  const highRisk = rows.filter((r) => r.risk === RISK_HIGH).length;
  const lowRisk = rows.filter((r) => r.risk === RISK_LOW).length;
  return { total: rows.length, highRisk, lowRisk, byPlaybook: buildPlaybookBuckets(rows) };
}
