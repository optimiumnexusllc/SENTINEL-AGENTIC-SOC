import type { Band } from './priority';
import type { ProfileFlags } from './admin-form';
import type {
  Agent,
  BillingPlan,
  ComplianceMatrix,
  FrameworkCoverage,
  FrameworksSummary,
  CreatedTenant,
  DashboardSummary,
  Worklist,
  Scorecard,
  DetectionsView,
  AttackPersistence,
  AttackBreadth,
  PendingApprovals,
  ReportSnapshotMeta,
  ScoreTrend,
  ExecutiveReport,
  Notification,
  OpenDeadlines,
  PlatformComplianceOverview,
  IssueAllReport,
  ChainVerifyResult,
  ExportLogHead,
  AnchorResult,
  AnchorLogEntry,
  PostureReport,
  Incident,
  IncidentSlaSummary,
  IncidentLifecycleSummary,
  NotificationDossier,
  PlaybookAction,
  PlaybookRun,
  PlaybookRunDetail,
  TenantProfile,
  NetworkPosture,
  NetworkPostureEvent,
  TenantSummary,
  UsageStatement,
  Vulnerability,
  SlaSummary,
  VulnRemediationSummary,
  AcceptedEntry,
  AuditEntry,
} from './types';

// Client de l'API Vigie (appels côté SERVEUR uniquement). Le tenant n'apparaît
// JAMAIS dans l'URL ni les en-têtes : il est porté par le jeton d'accès. Toute
// réponse non 2xx lève une erreur (pas d'échec silencieux — CLAUDE.md §4).

const DEFAULT_API_URL = 'http://vigie-api';
const HTTP_OK_MIN = 200;
const HTTP_OK_MAX = 300;
const HTTP_BAD_REQUEST = 400;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const HTTP_CONFLICT = 409;

// Résultat des mutations admin : les erreurs ATTENDUES (droit, conflit, saisie)
// sont renvoyées comme données pour affichage, pas levées (seul l'inattendu lève).
export type MutationReason = 'forbidden' | 'conflict' | 'bad_request' | 'not_found' | 'error';
export type EnrollResult =
  | { ok: true; status: string; agent_id: string; asset_id: string | null }
  | { ok: false; reason: MutationReason };
export type ProfileResult = { ok: true; profile: TenantProfile } | { ok: false; reason: MutationReason };

function reasonForStatus(status: number): MutationReason {
  if (status === HTTP_FORBIDDEN) return 'forbidden';
  if (status === HTTP_CONFLICT) return 'conflict';
  if (status === HTTP_BAD_REQUEST) return 'bad_request';
  if (status === HTTP_NOT_FOUND) return 'not_found';
  return 'error';
}

export function apiBase(): string {
  return process.env.VIGIE_API_URL ?? DEFAULT_API_URL;
}

export function vulnerabilitiesPath(band?: Band): string {
  if (!band) return '/v1/vulnerabilities';
  const params = new URLSearchParams({ band });
  return `/v1/vulnerabilities?${params.toString()}`;
}

export function authHeaders(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}`, Accept: 'application/json' };
}

export function isOk(status: number): boolean {
  return status >= HTTP_OK_MIN && status < HTTP_OK_MAX;
}

export async function listVulnerabilities(token: string, band?: Band): Promise<Vulnerability[]> {
  const res = await fetch(`${apiBase()}${vulnerabilitiesPath(band)}`, {
    headers: authHeaders(token),
    cache: 'no-store',
  });
  if (!isOk(res.status)) throw new Error(`API vulnérabilités a répondu ${res.status}`);
  return (await res.json()) as Vulnerability[];
}

export type AcceptResult = { ok: true } | { ok: false; reason: MutationReason };

export async function acceptVulnerability(
  token: string,
  id: string,
  reason: string,
  until: string,
): Promise<AcceptResult> {
  const res = await fetch(`${apiBase()}/v1/vulnerabilities/${encodeURIComponent(id)}/accept`, {
    method: 'POST',
    headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ reason, until }),
    cache: 'no-store',
  });
  if (isOk(res.status)) return { ok: true };
  return { ok: false, reason: reasonForStatus(res.status) };
}

export async function getAuditTrail(token: string, limit?: number, action?: string): Promise<AuditEntry[]> {
  const params = new URLSearchParams();
  if (limit !== undefined) params.set('limit', String(limit));
  if (action !== undefined && action.length > 0) params.set('action', action);
  const qs = params.toString();
  const res = await fetch(`${apiBase()}/v1/audit${qs ? `?${qs}` : ''}`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API piste d'audit a répondu ${res.status}`);
  return (await res.json()) as AuditEntry[];
}

export async function getAuditCsv(token: string, limit?: number, action?: string): Promise<string> {
  const params = new URLSearchParams();
  if (limit !== undefined) params.set('limit', String(limit));
  if (action !== undefined && action.length > 0) params.set('action', action);
  const qs = params.toString();
  const res = await fetch(`${apiBase()}/v1/audit/export.csv${qs ? `?${qs}` : ''}`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API export CSV audit a répondu ${res.status}`);
  return res.text();
}

export async function getAcceptedRegister(token: string): Promise<AcceptedEntry[]> {
  const res = await fetch(`${apiBase()}/v1/vulnerabilities/accepted`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API registre des acceptations a répondu ${res.status}`);
  return (await res.json()) as AcceptedEntry[];
}

export async function getSlaSummary(token: string): Promise<SlaSummary> {
  const res = await fetch(`${apiBase()}/v1/vulnerabilities/sla`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API résumé SLA a répondu ${res.status}`);
  return (await res.json()) as SlaSummary;
}

export async function getVulnRemediationMetrics(token: string): Promise<VulnRemediationSummary> {
  const res = await fetch(`${apiBase()}/v1/vulnerabilities/remediation-metrics`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API métriques de remédiation a répondu ${res.status}`);
  return (await res.json()) as VulnRemediationSummary;
}

export type RecomputeResult =
  | { ok: true; recomputed: number; changed: number; staleCti: number }
  | { ok: false; reason: MutationReason };

export async function recomputeVulnerabilities(token: string): Promise<RecomputeResult> {
  const res = await fetch(`${apiBase()}/v1/vulnerabilities/recompute`, {
    method: 'POST',
    headers: authHeaders(token),
    cache: 'no-store',
  });
  if (res.status >= HTTP_OK_MIN && res.status < HTTP_OK_MAX) {
    const body = (await res.json()) as { recomputed: number; changed: number; stale_cti: number };
    return { ok: true, recomputed: body.recomputed, changed: body.changed, staleCti: body.stale_cti };
  }
  return { ok: false, reason: reasonForStatus(res.status) };
}

export function notificationPath(incidentId: string): string {
  return `/v1/incidents/${encodeURIComponent(incidentId)}/notification`;
}

export async function listIncidents(token: string): Promise<Incident[]> {
  const res = await fetch(`${apiBase()}/v1/incidents`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API incidents a répondu ${res.status}`);
  return (await res.json()) as Incident[];
}

export async function getIncidentSlaSummary(token: string): Promise<IncidentSlaSummary> {
  const res = await fetch(`${apiBase()}/v1/incidents/sla`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API SLA incidents a répondu ${res.status}`);
  return (await res.json()) as IncidentSlaSummary;
}

export async function getIncidentMetrics(token: string): Promise<IncidentLifecycleSummary> {
  const res = await fetch(`${apiBase()}/v1/incidents/metrics`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API métriques incidents a répondu ${res.status}`);
  return (await res.json()) as IncidentLifecycleSummary;
}

export type AckResult = { ok: true } | { ok: false; reason: MutationReason };

export async function acknowledgeIncident(token: string, id: string): Promise<AckResult> {
  const res = await fetch(`${apiBase()}/v1/incidents/${encodeURIComponent(id)}/ack`, {
    method: 'POST',
    headers: authHeaders(token),
    cache: 'no-store',
  });
  if (isOk(res.status)) return { ok: true };
  return { ok: false, reason: reasonForStatus(res.status) };
}

export async function getNotification(token: string, incidentId: string): Promise<NotificationDossier | null> {
  const res = await fetch(`${apiBase()}${notificationPath(incidentId)}`, {
    headers: authHeaders(token),
    cache: 'no-store',
  });
  if (res.status === HTTP_NOT_FOUND) return null; // incident absent ou hors tenant
  if (!isOk(res.status)) throw new Error(`API notification a répondu ${res.status}`);
  return (await res.json()) as NotificationDossier;
}

// ---- Administration (rôle admin) ----

export async function getProfile(token: string): Promise<TenantProfile> {
  const res = await fetch(`${apiBase()}/v1/admin/profile`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API profil a répondu ${res.status}`);
  return (await res.json()) as TenantProfile;
}

// Posture réseau du tenant (surface d'administration remontée par SENTINEL).
// null quand rien n'a été remonté : la tuile de score omet alors le signal réseau.
export async function getNetworkPosture(token: string): Promise<NetworkPosture | null> {
  const res = await fetch(`${apiBase()}/v1/admin/network-posture`, { headers: authHeaders(token), cache: 'no-store' });
  if (res.status === HTTP_NOT_FOUND) return null;
  if (!isOk(res.status)) throw new Error(`API posture réseau a répondu ${res.status}`);
  return (await res.json()) as NetworkPosture;
}

// Journal des changements de posture réseau (audit), du plus récent au plus ancien.
export async function getNetworkPostureHistory(token: string): Promise<NetworkPostureEvent[]> {
  const res = await fetch(`${apiBase()}/v1/admin/network-posture/history`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API historique posture a répondu ${res.status}`);
  return (await res.json()) as NetworkPostureEvent[];
}

export async function listAgents(token: string): Promise<Agent[]> {
  const res = await fetch(`${apiBase()}/v1/admin/agents`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API agents a répondu ${res.status}`);
  return (await res.json()) as Agent[];
}

export async function setProfile(
  token: string,
  flags: { is_manufacturer: boolean; is_essential_entity: boolean; is_financial_entity: boolean },
): Promise<ProfileResult> {
  const res = await fetch(`${apiBase()}/v1/admin/profile`, {
    method: 'PUT',
    headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify(flags),
    cache: 'no-store',
  });
  if (res.status >= HTTP_OK_MIN && res.status < HTTP_OK_MAX) {
    return { ok: true, profile: (await res.json()) as TenantProfile };
  }
  return { ok: false, reason: reasonForStatus(res.status) };
}

// ---- Onboarding tenant (rôle plateforme) ----

export type CreateTenantResult = { ok: true; tenant: CreatedTenant } | { ok: false; reason: MutationReason };

export async function listTenants(token: string): Promise<TenantSummary[]> {
  const res = await fetch(`${apiBase()}/v1/tenants`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API tenants a répondu ${res.status}`);
  return (await res.json()) as TenantSummary[];
}

export async function createTenant(
  token: string,
  input: { slug: string; name: string; profile: ProfileFlags | null },
): Promise<CreateTenantResult> {
  const body: Record<string, unknown> = { slug: input.slug, name: input.name };
  if (input.profile) body.profile = input.profile;
  const res = await fetch(`${apiBase()}/v1/tenants`, {
    method: 'POST',
    headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  if (isOk(res.status)) return { ok: true, tenant: (await res.json()) as CreatedTenant };
  return { ok: false, reason: reasonForStatus(res.status) };
}

// ---- Conformité (rôle admin ou plateforme) ----

export async function getComplianceMatrix(token: string): Promise<ComplianceMatrix> {
  const res = await fetch(`${apiBase()}/v1/compliance/matrix`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API conformité a répondu ${res.status}`);
  return (await res.json()) as ComplianceMatrix;
}

export async function getNis2Measures(token: string): Promise<FrameworkCoverage> {
  const res = await fetch(`${apiBase()}/v1/compliance/nis2-measures`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API couverture NIS2 a répondu ${res.status}`);
  return (await res.json()) as FrameworkCoverage;
}

export async function getDoraMeasures(token: string): Promise<FrameworkCoverage> {
  const res = await fetch(`${apiBase()}/v1/compliance/dora-measures`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API couverture DORA a répondu ${res.status}`);
  return (await res.json()) as FrameworkCoverage;
}

export async function getCraMeasures(token: string): Promise<FrameworkCoverage> {
  const res = await fetch(`${apiBase()}/v1/compliance/cra-measures`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API couverture CRA a répondu ${res.status}`);
  return (await res.json()) as FrameworkCoverage;
}

export async function getFrameworksSummary(token: string): Promise<FrameworksSummary> {
  const res = await fetch(`${apiBase()}/v1/compliance/frameworks-summary`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API synthèse conformité a répondu ${res.status}`);
  return (await res.json()) as FrameworksSummary;
}

export async function getOpenDeadlines(token: string): Promise<OpenDeadlines> {
  const res = await fetch(`${apiBase()}/v1/incidents/deadlines`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API échéances a répondu ${res.status}`);
  return (await res.json()) as OpenDeadlines;
}

export async function getPlatformCompliance(token: string): Promise<PlatformComplianceOverview> {
  const res = await fetch(`${apiBase()}/v1/platform/compliance`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API plateforme a répondu ${res.status}`);
  return (await res.json()) as PlatformComplianceOverview;
}

export async function getExportLogVerify(token: string): Promise<ChainVerifyResult> {
  const res = await fetch(`${apiBase()}/v1/platform/compliance/export-log/verify`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API vérification du journal a répondu ${res.status}`);
  return (await res.json()) as ChainVerifyResult;
}

export async function getExportLogHead(token: string): Promise<ExportLogHead> {
  const res = await fetch(`${apiBase()}/v1/platform/compliance/export-log/head`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API tête du journal a répondu ${res.status}`);
  return (await res.json()) as ExportLogHead;
}

export async function getCompliancePosture(token: string): Promise<PostureReport> {
  const res = await fetch(`${apiBase()}/v1/platform/compliance/posture`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API posture de conformité a répondu ${res.status}`);
  return (await res.json()) as PostureReport;
}

export async function anchorExportLog(token: string): Promise<AnchorResult> {
  const res = await fetch(`${apiBase()}/v1/platform/compliance/export-log/anchor`, { method: 'POST', headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API ancrage du journal a répondu ${res.status}`);
  return (await res.json()) as AnchorResult;
}

export async function getAnchorHistory(token: string): Promise<AnchorLogEntry[]> {
  const res = await fetch(`${apiBase()}/v1/platform/compliance/export-log/anchors`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API historique d'ancrage a répondu ${res.status}`);
  return (await res.json()) as AnchorLogEntry[];
}

// Récupère le bundle d'audit (tar.gz, binaire) ; renvoie la Response amont pour
// que le BFF relaie le flux et l'en-tête Content-Disposition tels quels.
export async function fetchArchiveExport(token: string): Promise<Response> {
  const res = await fetch(`${apiBase()}/v1/platform/compliance/archive-export`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API export d'archive a répondu ${res.status}`);
  return res;
}

export async function getPlatformComplianceCsv(token: string): Promise<string> {
  const res = await fetch(`${apiBase()}/v1/platform/compliance.csv`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API CSV parc a répondu ${res.status}`);
  return res.text();
}

// Émission groupée sous leadership. Renvoie le rapport, ou un statut 409 (déjà en
// cours sur une autre réplique) distingué honnêtement de toute autre erreur.
export async function postPlatformIssueAll(token: string): Promise<{ status: number; report: IssueAllReport | null }> {
  const res = await fetch(`${apiBase()}/v1/platform/compliance/issue-all`, {
    method: 'POST',
    headers: authHeaders(token),
    cache: 'no-store',
  });
  if (res.status === HTTP_CONFLICT) return { status: HTTP_CONFLICT, report: null };
  if (!isOk(res.status)) throw new Error(`API émission groupée a répondu ${res.status}`);
  return { status: res.status, report: (await res.json()) as IssueAllReport };
}

// ---- Facturation (rôle admin ou plateforme) ----

export function usagePath(period: string): string {
  const params = new URLSearchParams({ period });
  return `/v1/billing/usage?${params.toString()}`;
}

export async function getUsage(token: string, period: string): Promise<UsageStatement> {
  const res = await fetch(`${apiBase()}${usagePath(period)}`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API facturation a répondu ${res.status}`);
  return (await res.json()) as UsageStatement;
}

export async function getComplianceReportPdf(token: string): Promise<ArrayBuffer> {
  const res = await fetch(`${apiBase()}/v1/compliance/report.pdf`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API relevé PDF a répondu ${res.status}`);
  return res.arrayBuffer();
}

export async function getComplianceTsr(token: string): Promise<{ ok: true; token: ArrayBuffer } | { ok: false; status: number }> {
  const res = await fetch(`${apiBase()}/v1/compliance/report.tsr`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) return { ok: false, status: res.status }; // 503 = TSA non configurée/injoignable
  return { ok: true, token: await res.arrayBuffer() };
}

export async function getBillingPlan(token: string): Promise<BillingPlan | null> {
  const res = await fetch(`${apiBase()}/v1/billing/plan`, { headers: authHeaders(token), cache: 'no-store' });
  if (res.status === HTTP_NOT_FOUND) return null; // aucune grille posée pour ce tenant
  if (!isOk(res.status)) throw new Error(`API grille a répondu ${res.status}`);
  return (await res.json()) as BillingPlan;
}

export async function getDashboardSummary(token: string): Promise<DashboardSummary> {
  const res = await fetch(`${apiBase()}/v1/dashboard/summary`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API dashboard a répondu ${res.status}`);
  return (await res.json()) as DashboardSummary;
}

export async function getWorklist(token: string): Promise<Worklist> {
  const res = await fetch(`${apiBase()}/v1/dashboard/worklist`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API worklist a répondu ${res.status}`);
  return (await res.json()) as Worklist;
}

export async function getScorecard(token: string): Promise<Scorecard> {
  const res = await fetch(`${apiBase()}/v1/dashboard/scorecard`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API scorecard a répondu ${res.status}`);
  return (await res.json()) as Scorecard;
}

export async function getScoreTrend(token: string): Promise<ScoreTrend> {
  const res = await fetch(`${apiBase()}/v1/dashboard/trend`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API trend a répondu ${res.status}`);
  return (await res.json()) as ScoreTrend;
}

export async function getDetections(token: string): Promise<DetectionsView> {
  const res = await fetch(`${apiBase()}/v1/dashboard/detections`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API detections a répondu ${res.status}`);
  return (await res.json()) as DetectionsView;
}

export async function getAttackPersistence(token: string): Promise<AttackPersistence> {
  const res = await fetch(`${apiBase()}/v1/dashboard/attack-persistence`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API attack-persistence a répondu ${res.status}`);
  return (await res.json()) as AttackPersistence;
}

export async function getAttackBreadth(token: string): Promise<AttackBreadth> {
  const res = await fetch(`${apiBase()}/v1/dashboard/attack-breadth`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API attack-breadth a répondu ${res.status}`);
  return (await res.json()) as AttackBreadth;
}

export async function getPendingApprovals(token: string): Promise<PendingApprovals> {
  const res = await fetch(`${apiBase()}/v1/playbook-runs/pending-approvals`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API pending-approvals a répondu ${res.status}`);
  return (await res.json()) as PendingApprovals;
}

export async function getReportSnapshots(token: string): Promise<ReportSnapshotMeta[]> {
  const res = await fetch(`${apiBase()}/v1/dashboard/report/snapshots`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API report/snapshots a répondu ${res.status}`);
  return (await res.json()) as ReportSnapshotMeta[];
}

export async function getReportSnapshot(token: string, period: string): Promise<ExecutiveReport | null> {
  const res = await fetch(`${apiBase()}/v1/dashboard/report/snapshots/${encodeURIComponent(period)}`, {
    headers: authHeaders(token),
    cache: 'no-store',
  });
  if (res.status === HTTP_NOT_FOUND) return null;
  if (!isOk(res.status)) throw new Error(`API report/snapshot a répondu ${res.status}`);
  return (await res.json()) as ExecutiveReport;
}

export async function getExecutiveReport(token: string): Promise<ExecutiveReport> {
  const res = await fetch(`${apiBase()}/v1/dashboard/report`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API rapport a répondu ${res.status}`);
  return (await res.json()) as ExecutiveReport;
}

export async function getOpenNotifications(token: string): Promise<Notification[]> {
  const res = await fetch(`${apiBase()}/v1/notifications?open=1`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API notifications a répondu ${res.status}`);
  return (await res.json()) as Notification[];
}

// ---- SOAR / playbooks ----

export type DecideActionResult = { ok: true; action: PlaybookAction } | { ok: false; reason: MutationReason };

export async function listPlaybookRuns(token: string): Promise<PlaybookRun[]> {
  const res = await fetch(`${apiBase()}/v1/playbook-runs`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API playbook-runs a répondu ${res.status}`);
  return (await res.json()) as PlaybookRun[];
}

export async function getPlaybookRun(token: string, id: string): Promise<PlaybookRunDetail | null> {
  const res = await fetch(`${apiBase()}/v1/playbook-runs/${encodeURIComponent(id)}`, {
    headers: authHeaders(token),
    cache: 'no-store',
  });
  if (res.status === HTTP_NOT_FOUND) return null;
  if (!isOk(res.status)) throw new Error(`API playbook-run a répondu ${res.status}`);
  return (await res.json()) as PlaybookRunDetail;
}

export async function decideAction(
  token: string,
  runId: string,
  actionId: string,
  approve: boolean,
): Promise<DecideActionResult> {
  const verb = approve ? 'approve' : 'reject';
  const res = await fetch(
    `${apiBase()}/v1/playbook-runs/${encodeURIComponent(runId)}/actions/${encodeURIComponent(actionId)}/${verb}`,
    { method: 'POST', headers: authHeaders(token), cache: 'no-store' },
  );
  if (res.status >= HTTP_OK_MIN && res.status < HTTP_OK_MAX) {
    return { ok: true, action: (await res.json()) as PlaybookAction };
  }
  return { ok: false, reason: reasonForStatus(res.status) };
}

export async function enrollAgent(
  token: string,
  input: { agentId: string; assetId: string | null },
): Promise<EnrollResult> {
  const res = await fetch(`${apiBase()}/v1/admin/agents`, {
    method: 'POST',
    headers: { ...authHeaders(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ agent_id: input.agentId, asset_id: input.assetId }),
    cache: 'no-store',
  });
  if (res.status >= HTTP_OK_MIN && res.status < HTTP_OK_MAX) {
    const body = (await res.json()) as { status: string; agent_id: string; asset_id: string | null };
    return { ok: true, status: body.status, agent_id: body.agent_id, asset_id: body.asset_id };
  }
  return { ok: false, reason: reasonForStatus(res.status) };
}
