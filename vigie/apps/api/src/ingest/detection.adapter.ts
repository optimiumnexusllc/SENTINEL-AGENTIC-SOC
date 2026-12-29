// Normalisation d'une détection SENTINEL (enveloppe OCSF-lite publiée sur le topic
// detections.<tenant> du bus) vers un constat d'incident Vigie. Pur et testable :
// aucune I/O, aucune décision à effet.
import { createHash } from 'node:crypto';

export type Severity = 'S1' | 'S2' | 'S3' | 'S4';

export interface DetectionEnvelope {
  tenant?: string; // slug SENTINEL (résolu en UUID Vigie par le service)
  severity_id?: number; // OCSF: 1 Info · 2 Low · 3 Medium · 4 High · 5 Critical · 6 Fatal
  message?: string;
  finding?: { mitre?: string | null; tactic?: string | null; rule_id?: string | null };
  observables?: { type?: string; value?: string }[];
  metadata?: { product?: { feature?: string } };
}

export interface NormalizedDetection {
  tenantSlug: string;
  severity: Severity;
  ref: string;
  mitre: string | null;
  tactic: string | null;
  ruleGroups: string[];
  sourceIp: string | null;
  feature: string | null;
  personalDataBreach: boolean;
  highRiskToRights: boolean;
  breachNature: BreachNature;
}

// Nature de l'atteinte au sens RGPD art. 4(12), pour guider la rédaction de la
// notification. `null` quand la technique ne permet pas de la déterminer.
export type BreachNature = 'confidentiality' | 'availability' | 'integrity' | null;

// Violation de DONNÉES À CARACTÈRE PERSONNEL au sens RGPD art. 4(12) : « violation de
// la sécurité entraînant, de manière accidentelle ou illicite, la DESTRUCTION, la PERTE,
// l'ALTÉRATION, la DIVULGATION non autorisée de données [...] ». Une violation n'est donc
// PAS que de la confidentialité : l'atteinte à la disponibilité (chiffrement par rançongiciel,
// effacement) ou à l'intégrité (manipulation de données) en est une aussi. On dérive ces
// verdicts de façon déterministe et CONSERVATRICE de la technique/tactique prouvée, pour
// armer l'obligation de notification (art. 33). Ce n'est pas une qualification juridique :
// l'incident est marqué « à évaluer sous art. 33 ».
const EXFILTRATION_TACTIC = 'TA0010';
// Atteinte à la CONFIDENTIALITÉ : divulgation / sortie non autorisée de données.
const DISCLOSURE_TECHNIQUES: ReadonlySet<string> = new Set([
  'T1041', // Exfiltration via le canal C2
  'T1048', // Exfiltration via protocole alternatif
  'T1567', // Exfiltration via service web
  'T1530', // Données d'un dépôt de stockage cloud
]);
// Atteinte à la DISPONIBILITÉ, irréversible (destruction / perte) -> risque élevé pour
// les droits des personnes (art. 34 : communication aux personnes concernées).
const DESTRUCTION_TECHNIQUES: ReadonlySet<string> = new Set([
  'T1485', // Destruction de données
  'T1486', // Données chiffrées pour impact (rançongiciel)
  'T1561', // Effacement de disque
]);
// Atteinte à l'INTÉGRITÉ : altération de données (violation sans perte irréversible).
const ALTERATION_TECHNIQUES: ReadonlySet<string> = new Set([
  'T1565', // Manipulation de données
]);
const SUBTECHNIQUE_SEPARATOR = '.';
const PARENT = 0;

function parentTechnique(mitre: string): string {
  return mitre.split(SUBTECHNIQUE_SEPARATOR)[PARENT] ?? mitre;
}

function matches(mitre: string | null, set: ReadonlySet<string>): boolean {
  if (mitre === null) return false;
  return set.has(parentTechnique(mitre));
}

/**
 * Vrai si la détection implique une probable violation de données personnelles —
 * confidentialité (exfiltration), disponibilité (destruction/rançongiciel) ou intégrité
 * (altération). Déterministe : même tactique/technique → même verdict. Les sous-techniques
 * (ex. T1048.003) héritent du verdict de leur technique parente.
 */
export function impliesPersonalDataBreach(
  mitre: string | null,
  tactic: string | null,
): boolean {
  if (tactic === EXFILTRATION_TACTIC) return true;
  return (
    matches(mitre, DISCLOSURE_TECHNIQUES) ||
    matches(mitre, DESTRUCTION_TECHNIQUES) ||
    matches(mitre, ALTERATION_TECHNIQUES)
  );
}

/**
 * Vrai si la violation est susceptible d'engendrer un RISQUE ÉLEVÉ pour les droits des
 * personnes (RGPD art. 34), ici la perte irréversible de données personnelles (destruction,
 * rançongiciel, effacement). Conservateur : l'exfiltration seule n'est pas présumée à risque
 * élevé (cela dépend des données) et reste à l'appréciation de l'analyste.
 */
export function impliesHighRiskToRights(mitre: string | null): boolean {
  return matches(mitre, DESTRUCTION_TECHNIQUES);
}

/**
 * Nature de l'atteinte RGPD : CONFIDENTIALITÉ (exfiltration/divulgation), DISPONIBILITÉ
 * (destruction/rançongiciel/effacement) ou INTÉGRITÉ (altération), `null` sinon. Déterministe.
 * Guide le libellé de la notification sans se substituer à l'appréciation juridique.
 */
export function breachNatureOf(mitre: string | null, tactic: string | null): BreachNature {
  if (tactic === EXFILTRATION_TACTIC || matches(mitre, DISCLOSURE_TECHNIQUES)) return 'confidentiality';
  if (matches(mitre, DESTRUCTION_TECHNIQUES)) return 'availability';
  if (matches(mitre, ALTERATION_TECHNIQUES)) return 'integrity';
  return null;
}

// OCSF severity_id -> sévérité d'incident Vigie (S1..S4).
const OCSF_CRITICAL = 5; // 5 Critical, 6 Fatal -> S1
const OCSF_HIGH = 4; // 4 High -> S2
const OCSF_MEDIUM = 3; // 3 Medium -> S3

export function severityFromOcsf(severityId: number | undefined): Severity {
  if (typeof severityId !== 'number') return 'S3';
  if (severityId >= OCSF_CRITICAL) return 'S1';
  if (severityId === OCSF_HIGH) return 'S2';
  if (severityId === OCSF_MEDIUM) return 'S3';
  return 'S4';
}

function observableValue(env: DetectionEnvelope, type: string): string | null {
  const hit = (env.observables ?? []).find((o) => o.type === type && typeof o.value === 'string');
  return hit?.value ?? null;
}

/**
 * Clé d'idempotence d'une détection : SHA-256 de l'enveloppe. Deux livraisons de la
 * MÊME détection (rejeu du pont, livraison au-moins-une-fois du bus) sont dédoublonnées.
 */
export function detectionIdempotencyKey(env: DetectionEnvelope): string {
  return `sha256:${createHash('sha256').update(JSON.stringify(env)).digest('hex')}`;
}

export function normalizeDetection(env: DetectionEnvelope): NormalizedDetection {
  const mitre = env.finding?.mitre ?? null;
  const tactic = env.finding?.tactic ?? null;
  const ruleId = env.finding?.rule_id ?? null;
  const sourceIp = observableValue(env, 'ip');
  // Groupes de règle pour le mapping SOAR (playbook) : rule_id + technique ATT&CK.
  const ruleGroups = [ruleId, mitre].filter((g): g is string => typeof g === 'string' && g.length > 0);
  return {
    tenantSlug: (env.tenant ?? 'default').trim().toLowerCase() || 'default',
    severity: severityFromOcsf(env.severity_id),
    ref: `SENTINEL-${mitre ?? 'na'}-${sourceIp ?? 'na'}`,
    mitre,
    tactic,
    ruleGroups,
    sourceIp,
    feature: env.metadata?.product?.feature ?? null,
    personalDataBreach: impliesPersonalDataBreach(mitre, tactic),
    highRiskToRights: impliesHighRiskToRights(mitre),
    breachNature: breachNatureOf(mitre, tactic),
  };
}
