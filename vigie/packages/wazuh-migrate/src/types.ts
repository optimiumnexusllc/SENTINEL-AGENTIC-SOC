// Types du module d'audit et de migration Wazuh -> Vigie.

export interface WazuhManagerInfo {
  version: string; // ex. "4.14.0" ou "Wazuh v4.9.0"
}

export interface WazuhAgent {
  id: string;
  name: string;
  ip?: string;
  version?: string; // version de l'agent
  status: string; // active | disconnected | never_connected | pending
  group?: string[];
  os?: { platform?: string; name?: string; version?: string };
}

export interface WazuhConfigFlags {
  vulnerabilityDetector: boolean; // détecteur de vulnérabilités activé
  fileIntegrityMonitoring: boolean; // FIM activé
  tlsEnrollment: boolean; // enrôlement des agents en TLS
  authdPassword: boolean; // enrôlement protégé par mot de passe
}

export type Severity = 'high' | 'medium' | 'low' | 'info';

export interface AuditFinding {
  id: string;
  severity: Severity;
  title: string;
  detail: string;
}

export interface AuditReport {
  manager: { version: string; supported: boolean };
  agents: {
    total: number;
    active: number;
    disconnected: number;
    neverConnected: number;
    outdated: number;
  };
  findings: AuditFinding[];
}

export interface MigrationAgent {
  agent_id: string;
  hostname: string | null;
  criticality: string;
  exposure: string;
}

export interface MigrationPlan {
  tenant: string;
  agents: MigrationAgent[];
  skipped: { agent_id: string; reason: string }[];
  managerConfigSnippet: string;
}
