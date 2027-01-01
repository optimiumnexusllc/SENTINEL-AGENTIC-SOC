/**
 * CARTE DE SCORE (scorecard) du tenant — capstone KPI. Unifie les métriques
 * opérationnelles d'un SOC managé (réponse aux incidents + remédiation des
 * vulnérabilités) en une NOTE globale déterministe (A→F). Pur : aucune E/S.
 *
 * La note part de 100 et retranche des pénalités pondérées pour chaque
 * manquement mesuré (dépassements, incidents/vulnérabilités sans responsable).
 * La pondération est explicite et documentée : les dépassements de SLA pèsent
 * plus que l'absence d'assignation. Reproductible à partir des mêmes entrées.
 */
import type { LifecycleSummary } from '../incidents/incident-lifecycle';
import type { IncidentSlaSummary } from '../incidents/incident-sla';
import type { RemediationSummary } from '../vulnerabilities/remediation';
import type { SlaSummary } from '../vulnerabilities/sla';
import type { AdminSurface } from '../network-posture/network-posture.service';

const MAX_SCORE = 100;
const MIN_SCORE = 0;

// Pondérations des pénalités (points retranchés par élément en défaut).
const W_ACK_OVERDUE = 5; // incident non acquitté dans les délais
const W_RESOLUTION_OVERDUE = 5; // incident non résolu dans les délais
const W_VULN_SLA_OVERDUE = 4; // vulnérabilité hors délai de remédiation
const W_INCIDENT_UNASSIGNED = 2; // incident ouvert sans analyste
const W_VULN_UNASSIGNED = 1; // vulnérabilité ouverte sans responsable
// Posture réseau : une surface d'administration ouverte à tous (SSH 22 + API 55000)
// est une exposition structurelle, pénalisée une fois (pas par élément). 'restricted'
// et 'unknown' ne sont pas pénalisées (on ne pénalise pas ce qu'on ne mesure pas).
const W_ADMIN_SURFACE_OPEN = 8;
const OPEN_SURFACE: AdminSurface = 'open';
// Attaque persistante : une chaîne ATT&CK encore active au-delà de 24 h (campagne soutenue,
// non un pic) pèse par chaîne — un signal de compromission en cours plus grave qu'un retard
// opérationnel. Dérivée d'un contrôle déterministe (attack-persistence.ts).
const W_PERSISTENT_ATTACK = 6;
// Campagne multi-techniques : une entité frappée par plusieurs techniques distinctes (largeur,
// contrôle déterministe attack-breadth) est une attaque multi-étapes en cours. Pèse par entité
// concernée, au côté de la persistance (durée) — les deux faces d'une même campagne.
const W_MULTI_STAGE_CAMPAIGN = 5;
// Gouvernance : une action SOAR à effet laissée en attente d'approbation au-delà du délai
// (> 24 h) signifie que le garde-fou 4-eyes n'est pas exercé — la réponse réelle est bloquée.
// Pèse par action en dépassement, calculé par summarizeApprovalSla (même seuil que le rapport).
const W_APPROVAL_OVERDUE = 4;

// Seuils de note (score minimal pour chaque lettre).
const GRADE_A = 90;
const GRADE_B = 80;
const GRADE_C = 70;
const GRADE_D = 60;

export type Grade = 'A' | 'B' | 'C' | 'D' | 'F';

export interface ScorecardInput {
  readonly incidentLifecycle: LifecycleSummary;
  readonly incidentSla: IncidentSlaSummary;
  readonly remediation: RemediationSummary;
  readonly vulnSla: SlaSummary;
  // Posture réseau remontée par SENTINEL ; null si non remontée (aucune pénalité).
  readonly networkAdminSurface?: AdminSurface | null;
  // Nombre de chaînes d'attaque encore actives au-delà du seuil de durée (campagnes
  // soutenues) ; 0 ou absent si aucune. Calculé par summarizeAttackPersistence.
  readonly persistentChains?: number;
  // Nombre d'entités sous campagne multi-techniques (largeur) ; 0 ou absent si aucune.
  // Calculé par summarizeAttackBreadth (champ count).
  readonly multiStageCampaigns?: number;
  // Nombre d'actions SOAR à effet en attente d'approbation au-delà du seuil (> 24 h) ;
  // 0 ou absent si aucune. Calculé par summarizeApprovalSla (champ breaching).
  readonly approvalsOverdue?: number;
}

export interface Scorecard {
  readonly at: string;
  readonly grade: Grade;
  readonly score: number;
  readonly incidents: {
    readonly mtta_minutes: number | null;
    readonly mttr_minutes: number | null;
    readonly ack_overdue: number;
    readonly resolution_overdue: number;
    readonly unassigned_open: number;
  };
  readonly vulnerabilities: {
    readonly mttr_minutes: number | null;
    readonly open: number;
    readonly sla_overdue: number;
    readonly unassigned_open: number;
  };
  readonly findings: readonly string[];
}

function gradeOf(score: number): Grade {
  if (score >= GRADE_A) return 'A';
  if (score >= GRADE_B) return 'B';
  if (score >= GRADE_C) return 'C';
  if (score >= GRADE_D) return 'D';
  return 'F';
}

/**
 * Construit la carte de score d'un tenant à partir des résumés déjà calculés.
 * Déterministe : même entrée → même note. Les constats n'apparaissent que pour
 * les dimensions réellement en défaut (pas de bruit).
 */
export function buildScorecard(input: ScorecardInput, nowMs: number): Scorecard {
  const ackOverdue = input.incidentSla.overdue;
  const resolutionOverdue = input.incidentLifecycle.resolution_overdue;
  const incidentUnassigned = input.incidentLifecycle.unassigned_open;
  const vulnOverdue = input.vulnSla.overdue;
  const vulnUnassigned = input.remediation.unassigned_open;
  const adminSurfaceOpen = (input.networkAdminSurface ?? null) === OPEN_SURFACE;
  const persistentChains = input.persistentChains ?? MIN_SCORE;
  const multiStageCampaigns = input.multiStageCampaigns ?? MIN_SCORE;
  const approvalsOverdue = input.approvalsOverdue ?? MIN_SCORE;

  const penalty =
    ackOverdue * W_ACK_OVERDUE +
    resolutionOverdue * W_RESOLUTION_OVERDUE +
    vulnOverdue * W_VULN_SLA_OVERDUE +
    incidentUnassigned * W_INCIDENT_UNASSIGNED +
    vulnUnassigned * W_VULN_UNASSIGNED +
    persistentChains * W_PERSISTENT_ATTACK +
    multiStageCampaigns * W_MULTI_STAGE_CAMPAIGN +
    approvalsOverdue * W_APPROVAL_OVERDUE +
    (adminSurfaceOpen ? W_ADMIN_SURFACE_OPEN : MIN_SCORE);
  const score = Math.max(MIN_SCORE, MAX_SCORE - penalty);

  const findings: string[] = [];
  if (ackOverdue > 0) findings.push(`${ackOverdue} incident(s) non acquitté(s) dans les délais`);
  if (resolutionOverdue > 0) findings.push(`${resolutionOverdue} incident(s) non résolu(s) dans les délais`);
  if (vulnOverdue > 0) findings.push(`${vulnOverdue} vulnérabilité(s) hors délai de remédiation`);
  if (incidentUnassigned > 0) findings.push(`${incidentUnassigned} incident(s) ouvert(s) sans analyste`);
  if (vulnUnassigned > 0) findings.push(`${vulnUnassigned} vulnérabilité(s) ouverte(s) sans responsable`);
  if (adminSurfaceOpen) findings.push('surface d’administration ouverte à tous (SSH 22 + API 55000)');
  if (persistentChains > MIN_SCORE) {
    findings.push(`${persistentChains} chaîne(s) d’attaque persistante(s) (campagne active > 24 h)`);
  }
  if (multiStageCampaigns > MIN_SCORE) {
    findings.push(`${multiStageCampaigns} entité(s) sous campagne multi-techniques (attaque multi-étapes)`);
  }
  if (approvalsOverdue > MIN_SCORE) {
    findings.push(`${approvalsOverdue} action(s) SOAR à effet en attente d’approbation au-delà du délai (> 24 h)`);
  }

  return {
    at: new Date(nowMs).toISOString(),
    grade: gradeOf(score),
    score,
    incidents: {
      mtta_minutes: input.incidentLifecycle.mtta_minutes,
      mttr_minutes: input.incidentLifecycle.mttr_minutes,
      ack_overdue: ackOverdue,
      resolution_overdue: resolutionOverdue,
      unassigned_open: incidentUnassigned,
    },
    vulnerabilities: {
      mttr_minutes: input.remediation.mttr_minutes,
      open: input.remediation.open,
      sla_overdue: vulnOverdue,
      unassigned_open: vulnUnassigned,
    },
    findings,
  };
}
