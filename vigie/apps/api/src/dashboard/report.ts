/**
 * RAPPORT EXÉCUTIF du tenant — le livrable archivable d'un SOC managé. Consolide
 * la carte de score, les temps moyens (MTTA/MTTR), la posture et le détail SLA en
 * un document structuré, avec une SYNTHÈSE narrative déterministe (mêmes entrées
 * → même texte). Pur : aucune E/S. Le portail le rend en page imprimable (PDF).
 */
import type { Scorecard } from './scorecard';
import type { AdminSurface, NetworkPostureEvent } from '../network-posture/network-posture.service';
import type { TenantPosture } from './tenant-posture';
import type { IncidentSlaSummary } from '../incidents/incident-sla';
import type { SlaSummary } from '../vulnerabilities/sla';
import type { LifecycleSummary } from '../incidents/incident-lifecycle';
import type { RemediationSummary } from '../vulnerabilities/remediation';
import type { AttackPersistence } from './attack-persistence';
import type { AttackBreadth } from './attack-breadth';
import { summarizeApprovalSla, type ApprovalForSla, type ApprovalSla } from './approval-sla';

const MONTHS_IN_YEAR = 12;
const PERIOD_PAD = 2;
const JANUARY_INDEX = 0;

/**
 * Période (YYYY-MM) du MOIS PRÉCÉDENT par rapport à `nowMs` (UTC). Utilisé par la
 * génération mensuelle : au 1er du mois, on gèle le mois qui vient de se clore. Pur.
 */
export function previousMonthPeriod(nowMs: number): string {
  const d = new Date(nowMs);
  let year = d.getUTCFullYear();
  let month = d.getUTCMonth(); // 0..11, déjà « mois - 1 » par rapport au numéro humain
  if (month === JANUARY_INDEX) {
    year -= 1;
    month = MONTHS_IN_YEAR;
  }
  return `${year}-${String(month).padStart(PERIOD_PAD, '0')}`;
}

export interface ReportInput {
  readonly tenant: string;
  readonly scorecard: Scorecard;
  readonly posture: TenantPosture;
  readonly incidentSla: IncidentSlaSummary;
  readonly vulnSla: SlaSummary;
  readonly lifecycle: LifecycleSummary;
  readonly remediation: RemediationSummary;
  // Surface d'administration remontée par SENTINEL ; null si non remontée.
  readonly networkAdminSurface?: AdminSurface | null;
  // Journal des changements de posture connus à la génération (preuve d'audit figée).
  readonly postureHistory?: readonly NetworkPostureEvent[];
  // Campagnes d'attaque persistantes (contrôle déterministe) ; pour la ligne « Menace ».
  readonly attackPersistence?: AttackPersistence | null;
  // Campagnes multi-techniques par entité (largeur d'attaque) ; pour la ligne « Menace (largeur) ».
  readonly attackBreadth?: AttackBreadth | null;
  // Actions à effet en attente d'approbation 4-eyes ; pour la ligne « Gouvernance ».
  readonly pendingApprovals?: readonly ApprovalForSla[];
}

export interface ExecutiveReport {
  readonly title: string;
  readonly tenant: string;
  readonly generated_at: string;
  readonly grade: string;
  readonly score: number;
  readonly summary: readonly string[];
  readonly incidents: {
    readonly mtta_minutes: number | null;
    readonly mttr_minutes: number | null;
    readonly awaiting_ack: number;
    readonly ack_overdue: number;
    readonly resolution_overdue: number;
    readonly resolved: number;
    readonly unassigned_open: number;
    readonly by_severity: IncidentSlaSummary['by_severity'];
  };
  readonly vulnerabilities: {
    readonly mttr_minutes: number | null;
    readonly open: number;
    readonly sla_overdue: number;
    readonly unassigned_open: number;
    readonly by_band: SlaSummary['by_band'];
  };
  readonly posture: {
    readonly verdict: string;
    readonly findings: readonly string[];
  };
  readonly posture_history: readonly NetworkPostureEvent[];
}

const PRIORITY_BAND = 'P1';
const OPEN_SURFACE: AdminSurface = 'open';
const RESTRICTED_SURFACE: AdminSurface = 'restricted';
const NO_THREAT = 0;
const SINGLE_THREAT = 1;
const NO_PENDING = 0;

function fmtMinutes(m: number | null): string {
  return m === null ? 'non mesuré' : `${m} min`;
}

// Ligne « Menace » pour la synthèse direction : nomme la campagne la plus récemment active
// (chains triées) et, le cas échéant, le nombre total. null si aucune campagne persistante.
function threatLine(persistence: AttackPersistence | null): string | null {
  if (persistence === null || persistence.count === NO_THREAT) return null;
  const top = persistence.chains[0];
  const head =
    persistence.count === SINGLE_THREAT
      ? `campagne d’attaque active sur ${top.technique} depuis ${top.span_days} j`
      : `${persistence.count} campagnes d’attaque actives (la plus récente sur ${top.technique} depuis ${top.span_days} j)`;
  return `Menace : ${head} — compromission possible en cours, à investiguer.`;
}

// Ligne « Menace (largeur) » : une entité frappée par plusieurs techniques distinctes est
// une campagne multi-techniques. Complément de la persistance (durée) ; null si aucune.
function breadthLine(breadth: AttackBreadth | null): string | null {
  if (breadth === null || breadth.count === NO_THREAT) return null;
  const top = breadth.campaigns[0];
  const head =
    breadth.count === SINGLE_THREAT
      ? `entité ${top.entity} visée par ${top.stageCount} techniques distinctes`
      : `${breadth.count} entités sous campagne multi-techniques (la plus large : ${top.entity}, ${top.stageCount} techniques)`;
  return `Menace (largeur) : ${head} — attaque multi-étapes, à corréler.`;
}

// Ligne « Gouvernance » : l'arriéré d'approbation 4-eyes retarde la réponse réelle.
// Nomme le nombre en attente, la plus ancienne, et ce qui dépasse le seuil. null si file vide.
function approvalLine(sla: ApprovalSla | null): string | null {
  if (sla === null || sla.pending === NO_PENDING) return null;
  const oldest = sla.oldestAgeHours ?? NO_PENDING;
  if (sla.breaching > NO_PENDING) {
    return (
      `Gouvernance : ${sla.pending} action(s) à effet en attente d’approbation 4-eyes, ` +
      `dont ${sla.breaching} au-delà de ${sla.thresholdHours} h (la plus ancienne depuis ${oldest} h) — à décider.`
    );
  }
  return `Gouvernance : ${sla.pending} action(s) à effet en attente d’approbation 4-eyes (la plus ancienne depuis ${oldest} h).`;
}

/**
 * Construit la synthèse exécutive : 3 à 5 lignes déterministes résumant l'état.
 * Priorise ce qui compte (dépassements P1), reste honnête sur l'absence de mesure.
 */
function buildSummary(input: ReportInput, nowMs: number): string[] {
  const lines: string[] = [];
  lines.push(`Note globale ${input.scorecard.grade} (score ${input.scorecard.score}/100).`);
  lines.push(
    `Réponse aux incidents : MTTA ${fmtMinutes(input.lifecycle.mtta_minutes)}, ` +
      `MTTR ${fmtMinutes(input.lifecycle.mttr_minutes)}.`,
  );
  lines.push(`Remédiation des vulnérabilités : MTTR ${fmtMinutes(input.remediation.mttr_minutes)}.`);

  const p1Overdue = input.vulnSla.by_band[PRIORITY_BAND]?.overdue ?? 0;
  if (p1Overdue > 0) {
    lines.push(`Priorité : ${p1Overdue} vulnérabilité(s) P1 hors délai de remédiation — à traiter sans attendre.`);
  }
  // Menace active : une campagne d'attaque persistante est le signal le plus pressant pour
  // la direction — avant même l'exposition structurelle.
  const threat = threatLine(input.attackPersistence ?? null);
  if (threat !== null) lines.push(threat);
  // Largeur : une même entité frappée par plusieurs techniques — attaque multi-étapes, lue
  // juste après la menace persistante (durée) pour donner les deux faces à la direction.
  const breadth = breadthLine(input.attackBreadth ?? null);
  if (breadth !== null) lines.push(breadth);
  // Gouvernance : l'arriéré d'approbation 4-eyes est un frein opérationnel à la réponse —
  // juste après la menace, avant l'exposition structurelle.
  const approval = approvalLine(summarizeApprovalSla(input.pendingApprovals ?? [], nowMs));
  if (approval !== null) lines.push(approval);
  // Posture réseau : remonter la surface d'administration dans la narrative (lecture
  // direction immédiate), pas seulement dans la liste de constats.
  const surface = input.networkAdminSurface ?? null;
  if (surface === OPEN_SURFACE) {
    lines.push(
      'Exposition : surface d’administration ouverte à tous (SSH 22 + API 55000) — ' +
        'exposition structurelle à restreindre, elle pèse sur la note.',
    );
  } else if (surface === RESTRICTED_SURFACE) {
    lines.push('Exposition : surface d’administration restreinte à une plage — conforme.');
  }
  const totalDefaults =
    input.incidentSla.overdue + input.lifecycle.resolution_overdue + input.vulnSla.overdue;
  if (totalDefaults === 0 && input.posture.verdict === 'ok') {
    lines.push('Aucun dépassement de délai sur la période : posture nominale.');
  } else {
    lines.push(
      `${input.incidentSla.overdue} acquittement(s) et ${input.lifecycle.resolution_overdue} résolution(s) ` +
        `d'incident en dépassement ; ${input.vulnSla.overdue} vulnérabilité(s) hors délai SLA.`,
    );
  }
  return lines;
}

/** Assemble le rapport exécutif complet. Déterministe. */
export function buildExecutiveReport(input: ReportInput, nowMs: number): ExecutiveReport {
  return {
    title: `Rapport de sécurité — ${input.tenant}`,
    tenant: input.tenant,
    generated_at: new Date(nowMs).toISOString(),
    grade: input.scorecard.grade,
    score: input.scorecard.score,
    summary: buildSummary(input, nowMs),
    incidents: {
      mtta_minutes: input.lifecycle.mtta_minutes,
      mttr_minutes: input.lifecycle.mttr_minutes,
      awaiting_ack: input.incidentSla.open,
      ack_overdue: input.incidentSla.overdue,
      resolution_overdue: input.lifecycle.resolution_overdue,
      resolved: input.lifecycle.resolved,
      unassigned_open: input.lifecycle.unassigned_open,
      by_severity: input.incidentSla.by_severity,
    },
    vulnerabilities: {
      mttr_minutes: input.remediation.mttr_minutes,
      open: input.remediation.open,
      sla_overdue: input.vulnSla.overdue,
      unassigned_open: input.remediation.unassigned_open,
      by_band: input.vulnSla.by_band,
    },
    posture: {
      verdict: input.posture.verdict,
      findings: input.posture.findings,
    },
    posture_history: input.postureHistory ?? [],
  };
}
