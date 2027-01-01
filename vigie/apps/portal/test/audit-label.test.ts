import { describe, expect, it } from 'vitest';
import { auditLabel } from '@/lib/audit-label';

describe('auditLabel', () => {
  it('traduit les codes connus en catégorie et libellé lisibles', () => {
    expect(auditLabel('playbook_action_approved')).toEqual({ category: 'Décision SOAR', label: 'Action SOAR approuvée' });
    expect(auditLabel('playbook_action_rejected')).toEqual({ category: 'Décision SOAR', label: 'Action SOAR rejetée' });
    expect(auditLabel('vuln_recompute')).toEqual({ category: 'Vulnérabilité', label: 'Priorités recalculées' });
    expect(auditLabel('incident_resolve')).toEqual({ category: 'Incident', label: 'Incident résolu' });
    expect(auditLabel('notification_ack')).toEqual({ category: 'Notification', label: 'Notification acquittée' });
    expect(auditLabel('risk_accept')).toEqual({ category: 'Vulnérabilité', label: 'Risque accepté' });
  });

  it('catégorise un code inconnu par préfixe en gardant le code brut comme libellé', () => {
    expect(auditLabel('playbook_action_escalated')).toEqual({ category: 'Décision SOAR', label: 'playbook_action_escalated' });
    expect(auditLabel('incident_reopened')).toEqual({ category: 'Incident', label: 'incident_reopened' });
    expect(auditLabel('vuln_snoozed')).toEqual({ category: 'Vulnérabilité', label: 'vuln_snoozed' });
  });

  it('retombe sur « Autre » pour un code sans préfixe connu, sans le masquer', () => {
    expect(auditLabel('soar_block_ip')).toEqual({ category: 'Autre', label: 'soar_block_ip' });
    expect(auditLabel('something_else')).toEqual({ category: 'Autre', label: 'something_else' });
  });
});
