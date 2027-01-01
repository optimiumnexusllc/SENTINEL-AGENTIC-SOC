/**
 * Traduit un code d'action brut de la piste d'audit (ex. playbook_action_approved)
 * en catégorie et libellé LISIBLES pour l'auditeur. Pur et déterministe. Un code
 * inconnu retombe sur sa catégorie par préfixe et garde le code brut comme libellé
 * (honnête : on ne masque pas ce qu'on ne sait pas nommer). Le code brut reste
 * affiché par ailleurs pour la fidélité.
 */

export type AuditCategory =
  | 'Décision SOAR'
  | 'Incident'
  | 'Vulnérabilité'
  | 'Notification'
  | 'Autre';

export interface AuditLabel {
  readonly category: AuditCategory;
  readonly label: string;
}

const SOAR: AuditCategory = 'Décision SOAR';
const INCIDENT: AuditCategory = 'Incident';
const VULN: AuditCategory = 'Vulnérabilité';
const NOTIF: AuditCategory = 'Notification';
const OTHER: AuditCategory = 'Autre';

const KNOWN: Record<string, AuditLabel> = {
  playbook_action_approved: { category: SOAR, label: 'Action SOAR approuvée' },
  playbook_action_rejected: { category: SOAR, label: 'Action SOAR rejetée' },
  incident_ack: { category: INCIDENT, label: 'Incident acquitté' },
  incident_assign: { category: INCIDENT, label: 'Incident assigné' },
  incident_resolve: { category: INCIDENT, label: 'Incident résolu' },
  notification_ack: { category: NOTIF, label: 'Notification acquittée' },
  risk_accept: { category: VULN, label: 'Risque accepté' },
  vuln_assign: { category: VULN, label: 'Vulnérabilité assignée' },
  vuln_recompute: { category: VULN, label: 'Priorités recalculées' },
  vuln_remediate: { category: VULN, label: 'Vulnérabilité remédiée' },
  vuln_unassigned: { category: VULN, label: 'Vulnérabilité désassignée' },
};

// Repli par préfixe : catégorise un code futur sans le renommer (label = code brut).
const PREFIXES: readonly (readonly [string, AuditCategory])[] = [
  ['playbook_action_', SOAR],
  ['incident_', INCIDENT],
  ['vuln_', VULN],
  ['risk_', VULN],
  ['notification_', NOTIF],
];

function categoryByPrefix(action: string): AuditCategory {
  const hit = PREFIXES.find(([prefix]) => action.startsWith(prefix));
  return hit ? hit[1] : OTHER;
}

export function auditLabel(action: string): AuditLabel {
  return KNOWN[action] ?? { category: categoryByPrefix(action), label: action };
}
