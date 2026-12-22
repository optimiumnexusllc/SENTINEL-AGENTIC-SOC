import type { AuditFinding, AuditReport, WazuhAgent, WazuhConfigFlags, WazuhManagerInfo } from './types.ts';
import { isOlder, parseVersion, type SemVer } from './version.ts';

const SUPPORTED_MAJOR = 4;
const RECOMMENDED_MINOR = 14;
const RECOMMENDED: SemVer = { major: SUPPORTED_MAJOR, minor: RECOMMENDED_MINOR };

const STATUS_ACTIVE = 'active';
const STATUS_DISCONNECTED = 'disconnected';
const STATUS_NEVER = 'never_connected';

function isOutdated(agent: WazuhAgent): boolean {
  const v = parseVersion(agent.version);
  return v !== null && isOlder(v, RECOMMENDED);
}

/**
 * Audit PUR d'une installation Wazuh : état du gestionnaire, inventaire des
 * agents, et constats de configuration (sécurité/couverture). Aucune E/S.
 */
export function auditWazuh(info: WazuhManagerInfo, agents: WazuhAgent[], config: WazuhConfigFlags): AuditReport {
  const mv = parseVersion(info.version);
  const supported = mv !== null && mv.major >= SUPPORTED_MAJOR;

  const active = agents.filter((a) => a.status === STATUS_ACTIVE).length;
  const disconnected = agents.filter((a) => a.status === STATUS_DISCONNECTED).length;
  const neverConnected = agents.filter((a) => a.status === STATUS_NEVER).length;
  const outdated = agents.filter(isOutdated).length;

  const findings: AuditFinding[] = [];
  if (!supported) {
    findings.push({ id: 'manager-unsupported', severity: 'high', title: 'Gestionnaire non supporté', detail: `Version ${info.version} : Wazuh 4.x requis.` });
  } else if (mv !== null && isOlder(mv, RECOMMENDED)) {
    findings.push({ id: 'manager-outdated', severity: 'medium', title: 'Gestionnaire en retard', detail: `Version ${info.version} < ${RECOMMENDED.major}.${RECOMMENDED.minor} recommandée.` });
  }
  if (!config.vulnerabilityDetector) {
    findings.push({ id: 'no-vuln-detector', severity: 'high', title: 'Détecteur de vulnérabilités désactivé', detail: 'Requis pour la priorisation des vulnérabilités côté Vigie.' });
  }
  if (!config.tlsEnrollment) {
    findings.push({ id: 'enrollment-no-tls', severity: 'high', title: 'Enrôlement des agents sans TLS', detail: 'Activer la vérification TLS entre agents et gestionnaire.' });
  }
  if (!config.fileIntegrityMonitoring) {
    findings.push({ id: 'no-fim', severity: 'medium', title: 'Surveillance d’intégrité (FIM) désactivée', detail: 'Recommandée pour la détection de modifications.' });
  }
  if (!config.authdPassword) {
    findings.push({ id: 'enrollment-no-password', severity: 'medium', title: 'Enrôlement sans mot de passe', detail: 'Protéger l’enregistrement des agents par mot de passe.' });
  }
  if (disconnected > 0) {
    findings.push({ id: 'agents-disconnected', severity: 'medium', title: 'Agents déconnectés', detail: `${disconnected} agent(s) déconnecté(s) à investiguer.` });
  }
  if (neverConnected > 0) {
    findings.push({ id: 'agents-never-connected', severity: 'medium', title: 'Agents jamais connectés', detail: `${neverConnected} agent(s) enrôlé(s) mais jamais connecté(s).` });
  }
  if (outdated > 0) {
    findings.push({ id: 'agents-outdated', severity: 'medium', title: 'Agents en retard de version', detail: `${outdated} agent(s) sous la version ${RECOMMENDED.major}.${RECOMMENDED.minor}.` });
  }

  return {
    manager: { version: info.version, supported },
    agents: { total: agents.length, active, disconnected, neverConnected, outdated },
    findings,
  };
}
