// Normalisation d'une alerte Wazuh vers un constat du modèle Vigie. Pur et
// testable (test/wazuh-adapter.spec.ts) : aucune I/O, aucune décision à effet.

export interface WazuhAlert {
  agent?: { id?: string; name?: string };
  rule?: { id?: string; level?: number; description?: string; groups?: string[] };
  data?: { vulnerability?: { cve?: string; cvss3_score?: number; severity?: string } };
}

export type Severity = 'S1' | 'S2' | 'S3' | 'S4';
export type FindingKind = 'vulnerability' | 'incident';

export interface NormalizedFinding {
  kind: FindingKind;
  agentId: string | null;
  cve: string | null;
  cvss: number | null;
  severity: Severity;
  ref: string;
  description: string | null;
  personalData: boolean;
  ruleGroups: string[];
}

// Groupes de conformité Wazuh signalant des données personnelles (déclenche le
// volet RGPD du calcul de notification). Wazuh étiquette ses règles par cadre.
const PERSONAL_DATA_GROUPS = new Set(['gdpr', 'pci_dss', 'hipaa']);

function touchesPersonalData(alert: WazuhAlert): boolean {
  return (alert.rule?.groups ?? []).some((g) => PERSONAL_DATA_GROUPS.has(g));
}

const LEVEL_S1 = 12;
const LEVEL_S2 = 9;
const LEVEL_S3 = 6;

function severityFromLevel(level: number): Severity {
  if (level >= LEVEL_S1) return 'S1';
  if (level >= LEVEL_S2) return 'S2';
  if (level >= LEVEL_S3) return 'S3';
  return 'S4';
}

function isVulnerability(alert: WazuhAlert): boolean {
  if (alert.data?.vulnerability?.cve) return true;
  return (alert.rule?.groups ?? []).includes('vulnerability-detector');
}

export function normalize(alert: WazuhAlert): NormalizedFinding {
  const agentId = alert.agent?.id ?? null;
  const level = typeof alert.rule?.level === 'number' ? alert.rule.level : 0;
  const vuln = alert.data?.vulnerability;
  const cvss = typeof vuln?.cvss3_score === 'number' ? vuln.cvss3_score : null;
  return {
    kind: isVulnerability(alert) ? 'vulnerability' : 'incident',
    agentId,
    cve: vuln?.cve ?? null,
    cvss,
    severity: severityFromLevel(level),
    ref: `WZ-${agentId ?? 'na'}-${alert.rule?.id ?? 'x'}-${Date.now()}`,
    description: alert.rule?.description ?? null,
    personalData: touchesPersonalData(alert),
    ruleGroups: alert.rule?.groups ?? [],
  };
}
