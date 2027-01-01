import type { Band } from './priority';

export interface SlaBandCount {
  open: number;
  overdue: number;
}

export interface SlaSummary {
  at: string;
  open: number;
  overdue: number;
  due_soon: number;
  on_track: number;
  by_band: Record<string, SlaBandCount>;
}

export interface IncidentSlaSummary {
  at: string;
  open: number;
  overdue: number;
  due_soon: number;
  acknowledged: number;
  by_severity: Record<string, { open: number; overdue: number }>;
}

export interface Notification {
  id: string;
  kind: string;
  severity: 'info' | 'warning' | 'high' | 'critical';
  subject: string;
  body: string;
  created_at: string;
  acknowledged_at: string | null;
}

export interface ExecutiveReport {
  title: string;
  tenant: string;
  generated_at: string;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  score: number;
  summary: string[];
  incidents: {
    mtta_minutes: number | null;
    mttr_minutes: number | null;
    awaiting_ack: number;
    ack_overdue: number;
    resolution_overdue: number;
    resolved: number;
    unassigned_open: number;
    by_severity: Record<string, { open: number; overdue: number }>;
  };
  vulnerabilities: {
    mttr_minutes: number | null;
    open: number;
    sla_overdue: number;
    unassigned_open: number;
    by_band: Record<string, { open: number; overdue: number }>;
  };
  posture: { verdict: 'ok' | 'degraded'; findings: string[] };
  posture_history: NetworkPostureEvent[];
}

export interface ReportSnapshotMeta {
  period: string;
  generated_at: string;
  grade: string | null;
  score: number | null;
  digest: string;
}

export interface ScoreTrend {
  current_score: number;
  previous_score: number | null;
  previous_period: string | null;
  delta: number | null;
  direction: 'up' | 'down' | 'flat' | 'none';
}

export interface Scorecard {
  at: string;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  score: number;
  incidents: {
    mtta_minutes: number | null;
    mttr_minutes: number | null;
    ack_overdue: number;
    resolution_overdue: number;
    unassigned_open: number;
  };
  vulnerabilities: {
    mttr_minutes: number | null;
    open: number;
    sla_overdue: number;
    unassigned_open: number;
  };
  findings: string[];
}

/**
 * Posture réseau remontée par la plateforme SENTINEL : état de la surface
 * d'administration (SSH 22 + API 55000). `open` = ADMIN_CIDR=any (ouvert à tous),
 * `restricted` = limité à une plage, `unknown` = non remontée.
 */
export type AdminSurface = 'open' | 'restricted' | 'unknown';

export interface NetworkPosture {
  admin_surface: AdminSurface;
  admin_cidr: string | null;
}

export interface NetworkPostureEvent {
  admin_surface: AdminSurface;
  admin_cidr: string | null;
  recorded_at: string;
}

export interface PersistentChain {
  technique: string;
  first_seen: string;
  last_seen: string;
  span_days: number;
  count: number;
}

export interface AttackPersistence {
  count: number;
  chains: PersistentChain[];
}

export interface MultiStageCampaign {
  entity: string;
  techniques: string[];
  stageCount: number;
  count: number;
  multiStage: boolean;
  first_seen: string | null;
  last_seen: string | null;
  span_days: number | null;
}

export interface AttackBreadth {
  count: number;
  campaigns: MultiStageCampaign[];
}

export interface PendingApproval {
  actionId: string;
  runId: string;
  playbookId: string;
  runTitle: string;
  findingKind: string;
  findingRef: string;
  actionKind: string;
  description: string;
  risk: string;
  createdAt: string;
  ageHours: number;
}

export interface ApprovalSla {
  pending: number;
  oldestAgeHours: number | null;
  breaching: number;
  thresholdHours: number;
}

export interface PlaybookBucket {
  playbookId: string;
  title: string;
  count: number;
}

export interface PendingApprovalsSummary {
  total: number;
  highRisk: number;
  lowRisk: number;
  byPlaybook: PlaybookBucket[];
}

export interface PendingApprovals {
  items: PendingApproval[];
  summary: PendingApprovalsSummary;
  sla: ApprovalSla;
}

export interface VulnRemediationSummary {
  at: string;
  mttr_minutes: number | null;
  remediated: number;
  open: number;
  unassigned_open: number;
  assigned_open: number;
}

export interface IncidentLifecycleSummary {
  at: string;
  mtta_minutes: number | null;
  mttr_minutes: number | null;
  resolved: number;
  resolution_overdue: number;
  unassigned_open: number;
  assigned_open: number;
}

export interface AuditEntry {
  at: string;
  actor: string;
  action: string;
  target: string | null;
  detail: unknown;
}

export type AcceptanceStatus = 'active' | 'expiring_soon' | 'expired';

export interface AcceptedEntry {
  id: string;
  cve: string | null;
  component: string | null;
  accepted_reason: string | null;
  accepted_by: string | null;
  accepted_at: string | null;
  accepted_until: string;
  status: AcceptanceStatus;
}

export interface Vulnerability {
  id: string;
  cve: string | null;
  cvss: number | null;
  component: string | null;
  band: Band;
  score: number | null;
  state: string;
  kev: boolean;
  sla_due: string | null;
}

export interface Incident {
  id: string;
  ref: string;
  severity: string;
  status: string;
  aware_at: string | null;
  created_at: string;
  personal_data: boolean;
  high_risk: boolean;
  breach_nature: BreachNature;
}

export type DeadlineState = 'upcoming' | 'due_soon' | 'overdue' | 'conditional';

export interface RegulatoryStepStatus {
  state: DeadlineState;
  remaining_h?: number;
  note: string;
}

export interface RegulatoryStep {
  step: string;
  description: string;
  deadline: string | null;
  status: RegulatoryStepStatus;
}

export interface RegulatoryRegime {
  id: string;
  label: string;
  ref: string;
  recipients: string;
  steps: RegulatoryStep[];
  required_content: string[];
}

export interface TenantProfile {
  is_manufacturer: boolean;
  is_essential_entity: boolean;
  is_financial_entity: boolean;
  declared: boolean;
}

export interface Agent {
  agent_id: string;
  asset_id: string | null;
  enrolled_at: string;
}

export interface TenantSummary {
  id: string;
  slug: string;
  name: string;
}

export interface TenantProvisioning {
  idp: string;
  realm: string;
  tenant_claim: string;
  note: string;
}

export interface CreatedTenant extends TenantSummary {
  provisioning: TenantProvisioning;
}

export interface BillingPlan {
  currency: string;
  base_cents: number;
  incident_rate_cents: number;
  agent_rate_cents: number;
  vuln_rate_cents: number;
  updated_at: string;
}

export interface RegimeDeadline {
  label: string;
  within: string;
}

export interface RegimeStatus {
  id: string;
  framework: string;
  article: string;
  title: string;
  url: string;
  applicable: boolean;
  basis: string;
  deadlines: RegimeDeadline[];
}

export interface ComplianceMatrix {
  declared: boolean;
  profile: { is_manufacturer: boolean; is_essential_entity: boolean; is_financial_entity: boolean };
  regimes: RegimeStatus[];
}

export type MeasureStatus = 'covered' | 'partial' | 'out_of_scope';

export interface Measure {
  ref: string;
  title: string;
  status: MeasureStatus;
  controls: string[];
  note?: string;
}

export interface FrameworkCoverage {
  framework: string;
  article: string;
  url: string;
  measures: Measure[];
  summary: { covered: number; partial: number; out_of_scope: number; total: number };
}

export interface FrameworkSummaryRow {
  framework: string;
  article: string;
  url: string;
  covered: number;
  partial: number;
  out_of_scope: number;
  total: number;
  coverage_pct: number;
}

export interface PriorityMeasure {
  framework: string;
  ref: string;
  title: string;
  path?: string;
}

export interface FrameworksSummary {
  frameworks: FrameworkSummaryRow[];
  overall: { covered: number; partial: number; out_of_scope: number; total: number };
  priorities: PriorityMeasure[];
}

export interface PendingDeadline {
  incident_ref: string;
  regime_id: string;
  regime_label: string;
  regime_ref: string;
  step: string;
  description: string;
  deadline: string | null;
  state: DeadlineState;
  remaining_h?: number;
}

export interface DeadlineNext {
  regime_label: string;
  step: string;
  remaining_h: number | null;
  deadline: string | null;
  incident_ref: string;
}

export interface DeadlineSummary {
  overdue: number;
  due_soon: number;
  upcoming: number;
  next: DeadlineNext | null;
}

export interface OpenDeadlines {
  generated_at: string;
  open_incidents: number;
  pending: PendingDeadline[];
  summary: DeadlineSummary;
}

export interface TenantComplianceRow {
  id: string;
  slug: string;
  name: string;
  declared: boolean;
  applicable_regimes: number;
  overdue: number | null;
  due_soon: number | null;
  deadlines_available: boolean;
  last_issued_at: string | null;
  last_signed: boolean | null;
  last_timestamped: boolean | null;
  last_archived: boolean | null;
}

export interface PlatformComplianceOverview {
  generated_at: string;
  tenants: TenantComplianceRow[];
  totals: { tenants: number; declared: number; overdue: number; due_soon: number; issued: number; archived: number };
}

export interface TenantIssueResult {
  tenant: string;
  slug: string;
  skipped: boolean;
  issued: boolean;
  archived: boolean;
  error: string | null;
}

export interface IssueAllReport {
  ran: boolean;
  leader: string | null;
  generated_at: string;
  results: TenantIssueResult[];
  totals: { candidates: number; issued: number; archived: number; failed: number };
}

export interface ChainVerifyResult {
  ok: boolean;
  checked: number;
  total: number;
  broken_at: string | null;
  reason: string | null;
}

export interface ExportLogHead {
  head_hash: string | null;
  count: number;
  last_id: string | null;
  algorithm: string;
  signed: boolean;
  seal: string | null;
  key_id: string | null;
  timestamped: boolean;
  timestamp_token: string | null;
  at: string;
}

export interface AnchorResult extends ExportLogHead {
  archived: boolean;
  key: string | null;
}

export interface AnchorLogEntry {
  id: string;
  head_hash: string;
  archived: boolean;
  object_key: string | null;
  signed: boolean;
  timestamped: boolean;
  at: string;
}

export type PostureVerdict = 'ok' | 'degraded' | 'broken';

export interface PostureReport {
  at: string;
  verdict: PostureVerdict;
  chain: ChainVerifyResult;
  head: {
    head_hash: string | null;
    count: number;
    signed: boolean;
    key_id: string | null;
    timestamped: boolean;
  };
  anchoring: {
    last_success_at: string | null;
    age_seconds: number | null;
    fresh: boolean;
    threshold_seconds: number;
  };
  findings: string[];
}

export interface UsageLineItem {
  metric: string;
  quantity: number;
  unit_cents: number;
  amount_cents: number;
}

export interface UsageStatement {
  period: string;
  window: { start: string; end: string };
  quantities: { incidents: number; agents: number; vulnerabilities: number };
  priced: boolean;
  currency?: string;
  line_items?: UsageLineItem[];
  total_cents?: number;
  note?: string;
}

export interface TenantPosture {
  verdict: 'ok' | 'degraded';
  sla_overdue: number;
  incidents_overdue: number;
  findings: string[];
}

export interface DashboardSummary {
  incidents: { total: number; by_severity: Record<string, number> };
  vulnerabilities: { total: number; by_band: Record<string, number> };
  playbooks: { runs: number; pending_approvals: number };
  posture: TenantPosture;
}

export interface WorklistVuln {
  id: string;
  cve: string | null;
  band: string | null;
  sla_due: string | null;
  overdue_seconds: number;
}

export interface WorklistIncident {
  id: string;
  ref: string;
  severity: string | null;
  ack_due: string | null;
  overdue_seconds: number;
}

export interface Worklist {
  at: string;
  vulnerabilities: WorklistVuln[];
  incidents: WorklistIncident[];
}

export interface DetectionItem {
  id: string;
  ref: string;
  severity: string | null;
  mitre: string | null;
  source_ip: string | null;
  status: string;
  ack_status: string;
  aware_at: string | null;
}

export interface DetectionsView {
  at: string;
  detections: DetectionItem[];
}

export type ActionDecision = 'auto' | 'needs_approval' | 'blocked';
export type ActionState = 'proposed' | 'approved' | 'rejected';

export interface PlaybookRun {
  id: string;
  playbook_id: string;
  title: string;
  finding_kind: string;
  finding_ref: string;
  created_at: string;
}

export interface PlaybookAction {
  id: string;
  run_id: string;
  action_kind: string;
  description: string;
  risk: 'low' | 'high';
  decision: ActionDecision;
  guard_reason: string | null;
  state: ActionState;
  decided_by: string | null;
  decided_at: string | null;
}

export interface PlaybookRunDetail {
  run: PlaybookRun;
  actions: PlaybookAction[];
}

export type BreachNature = 'confidentiality' | 'availability' | 'integrity' | null;

export interface NotificationDossier {
  incident_ref: string;
  aware_at: string;
  assessed_at: string;
  severity: string | null;
  applicable_count: number;
  regimes: RegulatoryRegime[];
  profile_declared: boolean;
  breach_nature: BreachNature;
  breach_guidance: string | null;
  disclaimer: string;
}
