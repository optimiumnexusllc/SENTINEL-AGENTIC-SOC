// Moteur SOAR : évalue les playbooks applicables à un constat et attribue à
// chaque action une DÉCISION déterministe. Principe du dossier « l'IA propose,
// le code vérifie » : rien ne s'exécute sans contrôle en amont (guard). Toute
// action à effet (risk 'high') exige une approbation humaine (4-eyes) ; une
// action dont la garde échoue est BLOQUÉE (jamais exécutable). Pur et testable.

export type FindingKind = 'incident' | 'vulnerability';
export type Risk = 'low' | 'high';
export type Decision = 'auto' | 'needs_approval' | 'blocked';

export interface FindingContext {
  kind: FindingKind;
  severity: string; // S1..S4
  band?: string; // P1..P4 (vulnérabilité)
  personalData: boolean;
  ruleGroups: string[];
  agentId: string | null;
  // Nombre de chaînes d'attaque persistantes du tenant au moment du constat (contrôle
  // déterministe attack-persistence). > 0 ⇒ campagne soutenue en cours : déclenche la
  // réponse dédiée. Absent/0 pour un constat isolé.
  persistentChains?: number;
  // Nombre d'entités sous campagne MULTI-TECHNIQUES du tenant au moment du constat (contrôle
  // déterministe attack-breadth). > 0 ⇒ attaque multi-étapes en largeur : déclenche la
  // réponse dédiée. Absent/0 sinon.
  multiStageEntities?: number;
}

export interface GuardResult {
  ok: boolean;
  reason?: string;
}

interface ActionSpec {
  kind: string;
  description: string;
  risk: Risk;
  guard?: (ctx: FindingContext) => GuardResult;
}

interface PlaybookSpec {
  id: string;
  title: string;
  trigger: (ctx: FindingContext) => boolean;
  actions: ActionSpec[];
  // Jetons de ruleGroups (rule_id ou technique) auxquels ce playbook répond. Déclaratif,
  // consommé par le portail pour relier chaque chaîne de détection à sa réponse ; un test
  // vérifie qu'il reste cohérent avec `trigger`. Absent pour les playbooks déclenchés par un
  // drapeau (données personnelles) ou une bande de vulnérabilité, non par un groupe de règle.
  respondsTo?: readonly string[];
}

export interface PlaybookCatalogEntry {
  id: string;
  title: string;
  respondsTo: readonly string[];
}

export interface EvaluatedAction {
  kind: string;
  description: string;
  risk: Risk;
  decision: Decision;
  guardReason?: string;
}

export interface EvaluatedPlaybook {
  id: string;
  title: string;
  actions: EvaluatedAction[];
}

const SEVERE = new Set(['S1', 'S2']);
const NO_PERSISTENCE = 0;
const NO_MULTI_STAGE = 0;
// Jetons de la chaîne « attaque sur identifiants » : force brute (T1110 et ses
// sous-techniques .001/.003/.004) et comptes valides / compromission (T1078).
const BRUTE_FORCE_PREFIX = 'T1110';
const VALID_ACCOUNTS = 'T1078';

// Garde : le confinement exige un agent enrôlé (sinon l'action n'a pas de cible).
function requireAgent(ctx: FindingContext): GuardResult {
  return ctx.agentId
    ? { ok: true }
    : { ok: false, reason: 'agent non enrôlé : confinement impossible' };
}

// Garde : escalade/confinement réservés aux constats graves.
function requireSevere(ctx: FindingContext): GuardResult {
  return SEVERE.has(ctx.severity)
    ? { ok: true }
    : { ok: false, reason: 'constat non grave : action non justifiée' };
}

const CATALOG: PlaybookSpec[] = [
  {
    id: 'pb-ransomware',
    title: 'Réponse rançongiciel / compromission grave',
    respondsTo: ['ransomware'],
    trigger: (c) => c.kind === 'incident' && (c.ruleGroups.includes('ransomware') || c.severity === 'S1'),
    actions: [
      { kind: 'isolate_host', description: 'Isoler l’hôte du réseau', risk: 'high', guard: requireAgent },
      { kind: 'disable_account', description: 'Désactiver le compte compromis', risk: 'high', guard: requireSevere },
      { kind: 'open_ticket', description: 'Ouvrir un ticket d’incident', risk: 'low' },
      { kind: 'notify_csirt', description: 'Notifier le CSIRT interne', risk: 'low' },
    ],
  },
  {
    id: 'pb-defense-evasion',
    title: 'Altération des défenses (aveuglement du SOC)',
    respondsTo: ['defense_evasion'],
    trigger: (c) => c.kind === 'incident' && c.ruleGroups.includes('defense_evasion'),
    actions: [
      { kind: 'isolate_host', description: 'Isoler l’hôte (défenses altérées)', risk: 'high', guard: requireAgent },
      { kind: 'rearm_defenses', description: 'Ré-armer EDR/audit/pare-feu sur l’hôte', risk: 'high', guard: requireAgent },
      { kind: 'open_ticket', description: 'Ouvrir un ticket d’incident', risk: 'low' },
      { kind: 'notify_csirt', description: 'Notifier le CSIRT interne', risk: 'low' },
    ],
  },
  {
    id: 'pb-foothold',
    title: 'Prise de pied (persistance établie après exécution)',
    respondsTo: ['persistence'],
    trigger: (c) => c.kind === 'incident' && c.ruleGroups.includes('persistence'),
    actions: [
      { kind: 'inspect_persistence', description: 'Inspecter la tâche/service/clé de persistance', risk: 'low' },
      { kind: 'disable_persistence', description: 'Désactiver le mécanisme de persistance sur l’hôte', risk: 'high', guard: requireAgent },
      { kind: 'isolate_host', description: 'Isoler l’hôte (confinement)', risk: 'high', guard: requireAgent },
      { kind: 'open_ticket', description: 'Ouvrir un ticket d’incident', risk: 'low' },
      { kind: 'notify_csirt', description: 'Notifier le CSIRT interne', risk: 'low' },
    ],
  },
  {
    id: 'pb-discovery',
    title: 'Reconnaissance sur hôte (cartographie avant la suite)',
    respondsTo: ['discovery'],
    trigger: (c) => c.kind === 'incident' && c.ruleGroups.includes('discovery'),
    // Réponse MESURÉE : une rafale de reconnaissance révèle une intention, pas encore un
    // impact — on renforce la surveillance et on collecte, sans confinement (le confinement
    // sur simple recon serait disproportionné). Toutes les actions sont sans effet (auto).
    actions: [
      { kind: 'raise_monitoring', description: 'Renforcer la surveillance de l’hôte (collecte accrue)', risk: 'low' },
      { kind: 'collect_host_inventory', description: 'Collecter l’inventaire de l’hôte (comptes, services, connexions)', risk: 'low' },
      { kind: 'open_ticket', description: 'Ouvrir un ticket d’investigation', risk: 'low' },
      { kind: 'notify_csirt', description: 'Notifier le CSIRT interne (reconnaissance détectée)', risk: 'low' },
    ],
  },
  {
    id: 'pb-exfiltration',
    title: 'Exfiltration de données',
    respondsTo: ['T1041'],
    trigger: (c) => c.kind === 'incident' && c.ruleGroups.includes('T1041'),
    actions: [
      { kind: 'block_egress', description: 'Bloquer le flux sortant suspect', risk: 'high', guard: requireAgent },
      { kind: 'isolate_host', description: 'Isoler l’hôte source', risk: 'high', guard: requireAgent },
      { kind: 'preserve_evidence', description: 'Préserver les preuves (captures, journaux)', risk: 'low' },
      { kind: 'open_ticket', description: 'Ouvrir un ticket d’incident', risk: 'low' },
      { kind: 'notify_csirt', description: 'Notifier le CSIRT interne', risk: 'low' },
    ],
  },
  {
    id: 'pb-lateral-movement',
    title: 'Déplacement latéral',
    respondsTo: ['T1021'],
    trigger: (c) => c.kind === 'incident' && c.ruleGroups.includes('T1021'),
    actions: [
      { kind: 'disable_account', description: 'Désactiver le compte utilisé', risk: 'high', guard: requireSevere },
      { kind: 'isolate_host', description: 'Isoler les hôtes atteints', risk: 'high', guard: requireAgent },
      { kind: 'force_reauth', description: 'Forcer la ré-authentification (révocation de session)', risk: 'high', guard: requireSevere },
      { kind: 'open_ticket', description: 'Ouvrir un ticket d’incident', risk: 'low' },
      { kind: 'notify_csirt', description: 'Notifier le CSIRT interne', risk: 'low' },
    ],
  },
  {
    id: 'pb-privilege-escalation',
    title: 'Élévation de privilèges',
    respondsTo: ['T1068', 'T1548'],
    trigger: (c) => c.kind === 'incident' && (c.ruleGroups.includes('T1068') || c.ruleGroups.includes('T1548')),
    actions: [
      { kind: 'disable_account', description: 'Désactiver le compte élevé', risk: 'high', guard: requireSevere },
      { kind: 'revoke_privileges', description: 'Révoquer les privilèges indûment obtenus', risk: 'high', guard: requireAgent },
      { kind: 'open_ticket', description: 'Ouvrir un ticket d’incident', risk: 'low' },
      { kind: 'notify_csirt', description: 'Notifier le CSIRT interne', risk: 'low' },
    ],
  },
  {
    id: 'pb-credential-access',
    title: 'Attaque sur identifiants / compte compromis',
    respondsTo: [BRUTE_FORCE_PREFIX, VALID_ACCOUNTS],
    trigger: (c) =>
      c.kind === 'incident' &&
      c.ruleGroups.some((g) => g.startsWith(BRUTE_FORCE_PREFIX) || g === VALID_ACCOUNTS),
    actions: [
      { kind: 'disable_account', description: 'Désactiver le compte visé / compromis', risk: 'high', guard: requireSevere },
      { kind: 'revoke_sessions', description: 'Révoquer les sessions actives du compte', risk: 'high', guard: requireSevere },
      { kind: 'enforce_mfa', description: 'Forcer une authentification forte (MFA) à la prochaine connexion', risk: 'high', guard: requireSevere },
      { kind: 'open_ticket', description: 'Ouvrir un ticket d’incident', risk: 'low' },
      { kind: 'notify_csirt', description: 'Notifier le CSIRT interne', risk: 'low' },
    ],
  },
  {
    id: 'pb-persistent-campaign',
    title: 'Campagne d’attaque persistante (compromission en cours)',
    // Déclenché par le drapeau de persistance (agrégat tenant), non par un groupe de règle :
    // pas de respondsTo. Une campagne soutenue est grave par nature (le contrôle déterministe
    // l'a prouvée) — escalade et confinement, sous garde 4-eyes / agent enrôlé.
    trigger: (c) => c.kind === 'incident' && (c.persistentChains ?? NO_PERSISTENCE) > NO_PERSISTENCE,
    actions: [
      { kind: 'open_ticket', description: 'Ouvrir un dossier de campagne persistante', risk: 'low' },
      { kind: 'notify_csirt', description: 'Notifier le CSIRT (campagne active soutenue)', risk: 'low' },
      { kind: 'escalate', description: 'Escalader au responsable sécurité (campagne soutenue)', risk: 'high' },
      { kind: 'isolate_host', description: 'Isoler l’hôte de la chaîne active (confinement)', risk: 'high', guard: requireAgent },
    ],
  },
  {
    id: 'pb-multi-stage-campaign',
    title: 'Campagne multi-techniques (attaque multi-étapes)',
    // Déclenché par le drapeau de largeur (agrégat tenant attack-breadth), non par un groupe
    // de règle : pas de respondsTo. Une même entité frappée par plusieurs techniques distinctes
    // est une attaque multi-étapes — corrélation et confinement, sous garde 4-eyes / agent.
    trigger: (c) => c.kind === 'incident' && (c.multiStageEntities ?? NO_MULTI_STAGE) > NO_MULTI_STAGE,
    actions: [
      { kind: 'open_ticket', description: 'Ouvrir un dossier de campagne multi-techniques', risk: 'low' },
      { kind: 'notify_csirt', description: 'Notifier le CSIRT (attaque multi-étapes sur une entité)', risk: 'low' },
      { kind: 'escalate', description: 'Escalader au responsable sécurité (attaque multi-étapes)', risk: 'high' },
      { kind: 'isolate_host', description: 'Isoler l’hôte ciblé par plusieurs techniques', risk: 'high', guard: requireAgent },
    ],
  },
  {
    id: 'pb-data-breach',
    title: 'Violation de données personnelles',
    trigger: (c) => c.kind === 'incident' && c.personalData,
    actions: [
      { kind: 'open_ticket', description: 'Ouvrir un ticket de violation', risk: 'low' },
      { kind: 'notify_dpo', description: 'Alerter le DPO', risk: 'low' },
      { kind: 'start_regulatory_timer', description: 'Armer le minuteur de notification réglementaire', risk: 'low' },
    ],
  },
  {
    id: 'pb-critical-vuln',
    title: 'Vulnérabilité critique',
    trigger: (c) => c.kind === 'vulnerability' && c.band === 'P1',
    actions: [
      { kind: 'open_ticket', description: 'Ouvrir un ticket de remédiation', risk: 'low' },
      { kind: 'schedule_patch', description: 'Planifier le correctif (SLA P1)', risk: 'low' },
      { kind: 'escalate', description: 'Escalader au responsable sécurité', risk: 'high', guard: requireSevere },
    ],
  },
];

function decide(action: ActionSpec, ctx: FindingContext): EvaluatedAction {
  const guard = action.guard ? action.guard(ctx) : { ok: true };
  const base = { kind: action.kind, description: action.description, risk: action.risk };
  if (!guard.ok) return { ...base, decision: 'blocked', guardReason: guard.reason };
  return { ...base, decision: action.risk === 'high' ? 'needs_approval' : 'auto' };
}

/** Playbooks applicables au constat, chaque action portant sa décision. */
export function evaluate(ctx: FindingContext): EvaluatedPlaybook[] {
  return CATALOG.filter((pb) => pb.trigger(ctx)).map((pb) => ({
    id: pb.id,
    title: pb.title,
    actions: pb.actions.map((a) => decide(a, ctx)),
  }));
}

/**
 * Projection déclarative du catalogue : id, titre et jetons de ruleGroups auxquels chaque
 * playbook répond. Source de vérité pour relier une chaîne de détection à sa réponse ; le
 * miroir versionné côté portail (soar-catalog.json) est comparé à cette projection par un test.
 */
export function playbookCatalog(): readonly PlaybookCatalogEntry[] {
  return CATALOG.map((pb) => ({ id: pb.id, title: pb.title, respondsTo: pb.respondsTo ?? [] }));
}
