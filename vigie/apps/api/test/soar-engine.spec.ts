import { evaluate, type FindingContext } from '../src/soar/engine';

function ctx(partial: Partial<FindingContext>): FindingContext {
  return { kind: 'incident', severity: 'S3', personalData: false, ruleGroups: [], agentId: null, ...partial };
}

function action(pbs: ReturnType<typeof evaluate>, pbId: string, kind: string) {
  return pbs.find((p) => p.id === pbId)?.actions.find((a) => a.kind === kind);
}

describe('moteur SOAR', () => {
  it('déclenche le playbook rançongiciel sur incident S1', () => {
    const pbs = evaluate(ctx({ kind: 'incident', severity: 'S1', agentId: 'ag-1' }));
    expect(pbs.map((p) => p.id)).toContain('pb-ransomware');
    expect(action(pbs, 'pb-ransomware', 'isolate_host')?.decision).toBe('needs_approval'); // effet -> 4-eyes
    expect(action(pbs, 'pb-ransomware', 'open_ticket')?.decision).toBe('auto'); // sans effet
  });

  it('bloque le confinement si aucun agent (le code vérifie)', () => {
    const pbs = evaluate(ctx({ kind: 'incident', severity: 'S1', agentId: null }));
    const isolate = action(pbs, 'pb-ransomware', 'isolate_host');
    expect(isolate?.decision).toBe('blocked');
    expect(isolate?.guardReason).toContain('agent');
  });

  it('déclenche le playbook violation de données sur données personnelles', () => {
    const pbs = evaluate(ctx({ kind: 'incident', severity: 'S2', personalData: true }));
    expect(pbs.map((p) => p.id)).toContain('pb-data-breach');
    expect(action(pbs, 'pb-data-breach', 'notify_dpo')?.decision).toBe('auto');
  });

  it('escalade une vulnérabilité P1 mais exige une approbation', () => {
    const pbs = evaluate(ctx({ kind: 'vulnerability', severity: 'S1', band: 'P1' }));
    expect(pbs.map((p) => p.id)).toContain('pb-critical-vuln');
    expect(action(pbs, 'pb-critical-vuln', 'escalate')?.decision).toBe('needs_approval');
    expect(action(pbs, 'pb-critical-vuln', 'schedule_patch')?.decision).toBe('auto');
  });

  it('déclenche le playbook altération des défenses sur le groupe defense_evasion', () => {
    const pbs = evaluate(ctx({ kind: 'incident', severity: 'S2', ruleGroups: ['defense_evasion', 'T1562'], agentId: 'ag-9' }));
    expect(pbs.map((p) => p.id)).toContain('pb-defense-evasion');
    expect(action(pbs, 'pb-defense-evasion', 'rearm_defenses')?.decision).toBe('needs_approval'); // effet -> 4-eyes
    expect(action(pbs, 'pb-defense-evasion', 'notify_csirt')?.decision).toBe('auto'); // sans effet
  });

  it('bloque le ré-armement/confinement des défenses si aucun agent (le code vérifie)', () => {
    const pbs = evaluate(ctx({ kind: 'incident', severity: 'S2', ruleGroups: ['defense_evasion'], agentId: null }));
    const rearm = action(pbs, 'pb-defense-evasion', 'rearm_defenses');
    expect(rearm?.decision).toBe('blocked');
    expect(rearm?.guardReason).toContain('agent');
  });

  it('n’attache pas le playbook défenses sans le groupe defense_evasion', () => {
    const pbs = evaluate(ctx({ kind: 'incident', severity: 'S1', ruleGroups: ['ransomware'], agentId: 'ag-1' }));
    expect(pbs.map((p) => p.id)).not.toContain('pb-defense-evasion');
  });

  it('déclenche le playbook prise de pied sur le groupe persistence', () => {
    const pbs = evaluate(ctx({ kind: 'incident', severity: 'S2', ruleGroups: ['persistence', 'T1547'], agentId: 'ag-7' }));
    expect(pbs.map((p) => p.id)).toContain('pb-foothold');
    expect(action(pbs, 'pb-foothold', 'disable_persistence')?.decision).toBe('needs_approval'); // effet -> 4-eyes
    expect(action(pbs, 'pb-foothold', 'inspect_persistence')?.decision).toBe('auto'); // inspection sans effet
  });

  it('bloque la désactivation de persistance si aucun agent (le code vérifie)', () => {
    const pbs = evaluate(ctx({ kind: 'incident', severity: 'S2', ruleGroups: ['persistence'], agentId: null }));
    const disable = action(pbs, 'pb-foothold', 'disable_persistence');
    expect(disable?.decision).toBe('blocked');
    expect(disable?.guardReason).toContain('agent');
  });

  it('n’attache pas le playbook prise de pied sans le groupe persistence', () => {
    const pbs = evaluate(ctx({ kind: 'incident', severity: 'S1', ruleGroups: ['ransomware'], agentId: 'ag-1' }));
    expect(pbs.map((p) => p.id)).not.toContain('pb-foothold');
  });

  it('déclenche le playbook exfiltration sur T1041', () => {
    const pbs = evaluate(ctx({ kind: 'incident', severity: 'S2', ruleGroups: ['network_egress', 'T1041'], agentId: 'ag-3' }));
    expect(pbs.map((p) => p.id)).toContain('pb-exfiltration');
    expect(action(pbs, 'pb-exfiltration', 'block_egress')?.decision).toBe('needs_approval');
    expect(action(pbs, 'pb-exfiltration', 'preserve_evidence')?.decision).toBe('auto');
  });

  it('bloque le blocage d’egress sans agent (le code vérifie)', () => {
    const pbs = evaluate(ctx({ kind: 'incident', severity: 'S2', ruleGroups: ['T1041'], agentId: null }));
    expect(action(pbs, 'pb-exfiltration', 'block_egress')?.decision).toBe('blocked');
  });

  it('déclenche le playbook déplacement latéral sur T1021', () => {
    const pbs = evaluate(ctx({ kind: 'incident', severity: 'S2', ruleGroups: ['authentication_success', 'T1021'], agentId: 'ag-4' }));
    expect(pbs.map((p) => p.id)).toContain('pb-lateral-movement');
    expect(action(pbs, 'pb-lateral-movement', 'disable_account')?.decision).toBe('needs_approval');
  });

  it('bloque la désactivation de compte sur constat non grave (déplacement latéral)', () => {
    const pbs = evaluate(ctx({ kind: 'incident', severity: 'S3', ruleGroups: ['T1021'], agentId: 'ag-4' }));
    const disable = action(pbs, 'pb-lateral-movement', 'disable_account');
    expect(disable?.decision).toBe('blocked');
    expect(disable?.guardReason).toContain('grave');
  });

  it('déclenche le playbook élévation de privilèges sur T1068 ou T1548', () => {
    expect(evaluate(ctx({ kind: 'incident', severity: 'S2', ruleGroups: ['T1068'], agentId: 'ag-5' })).map((p) => p.id)).toContain('pb-privilege-escalation');
    expect(evaluate(ctx({ kind: 'incident', severity: 'S2', ruleGroups: ['T1548'], agentId: 'ag-5' })).map((p) => p.id)).toContain('pb-privilege-escalation');
  });

  it('déclenche la réponse identifiants sur une sous-technique T1110 ou sur T1078', () => {
    const spray = evaluate(ctx({ kind: 'incident', severity: 'S2', ruleGroups: ['authentication_failed', 'T1110.003'] }));
    expect(spray.map((p) => p.id)).toContain('pb-credential-access');
    const compromise = evaluate(ctx({ kind: 'incident', severity: 'S2', ruleGroups: ['authentication_success', 'T1078'] }));
    expect(compromise.map((p) => p.id)).toContain('pb-credential-access');
    expect(action(compromise, 'pb-credential-access', 'enforce_mfa')?.decision).toBe('needs_approval');
  });

  it('ne confond pas identifiants et déplacement latéral (T1021)', () => {
    const lateral = evaluate(ctx({ kind: 'incident', severity: 'S2', ruleGroups: ['authentication_success', 'T1021'], agentId: 'ag-2' }));
    expect(lateral.map((p) => p.id)).not.toContain('pb-credential-access');
    expect(lateral.map((p) => p.id)).toContain('pb-lateral-movement');
  });

  it('bloque la désactivation de compte sur constat non grave (identifiants)', () => {
    const pbs = evaluate(ctx({ kind: 'incident', severity: 'S3', ruleGroups: ['T1110.001'] }));
    expect(action(pbs, 'pb-credential-access', 'disable_account')?.decision).toBe('blocked');
  });

  it('ne déclenche rien sur un constat anodin', () => {
    expect(evaluate(ctx({ kind: 'incident', severity: 'S4' }))).toHaveLength(0);
  });

  it('déclenche la réponse « campagne persistante » dès qu’une chaîne soutenue est active', () => {
    const pbs = evaluate(ctx({ kind: 'incident', severity: 'S3', persistentChains: 1, agentId: 'ag-7' }));
    expect(pbs.map((p) => p.id)).toContain('pb-persistent-campaign');
    // Escalade et confinement = effet -> approbation 4-eyes ; ticket + notification = auto.
    expect(action(pbs, 'pb-persistent-campaign', 'escalate')?.decision).toBe('needs_approval');
    expect(action(pbs, 'pb-persistent-campaign', 'isolate_host')?.decision).toBe('needs_approval');
    expect(action(pbs, 'pb-persistent-campaign', 'open_ticket')?.decision).toBe('auto');
    expect(action(pbs, 'pb-persistent-campaign', 'notify_csirt')?.decision).toBe('auto');
  });

  it('bloque le confinement de campagne persistante sans agent enrôlé (le code vérifie)', () => {
    const pbs = evaluate(ctx({ kind: 'incident', severity: 'S3', persistentChains: 1, agentId: null }));
    const isolate = action(pbs, 'pb-persistent-campaign', 'isolate_host');
    expect(isolate?.decision).toBe('blocked');
    expect(isolate?.guardReason).toContain('agent');
  });

  it('n’arme pas la réponse « campagne persistante » sans chaîne persistante', () => {
    const none = evaluate(ctx({ kind: 'incident', severity: 'S2', persistentChains: 0, agentId: 'ag-7' }));
    expect(none.map((p) => p.id)).not.toContain('pb-persistent-campaign');
    const absent = evaluate(ctx({ kind: 'incident', severity: 'S2', agentId: 'ag-7' }));
    expect(absent.map((p) => p.id)).not.toContain('pb-persistent-campaign');
  });

  it('déclenche la réponse « campagne multi-techniques » dès qu’une entité franchit le seuil de largeur', () => {
    const pbs = evaluate(ctx({ kind: 'incident', severity: 'S3', multiStageEntities: 1, agentId: 'ag-7' }));
    expect(pbs.map((p) => p.id)).toContain('pb-multi-stage-campaign');
    expect(action(pbs, 'pb-multi-stage-campaign', 'escalate')?.decision).toBe('needs_approval');
    expect(action(pbs, 'pb-multi-stage-campaign', 'isolate_host')?.decision).toBe('needs_approval');
    expect(action(pbs, 'pb-multi-stage-campaign', 'open_ticket')?.decision).toBe('auto');
    expect(action(pbs, 'pb-multi-stage-campaign', 'notify_csirt')?.decision).toBe('auto');
  });

  it('bloque le confinement multi-techniques sans agent enrôlé (le code vérifie)', () => {
    const pbs = evaluate(ctx({ kind: 'incident', severity: 'S3', multiStageEntities: 1, agentId: null }));
    const isolate = action(pbs, 'pb-multi-stage-campaign', 'isolate_host');
    expect(isolate?.decision).toBe('blocked');
    expect(isolate?.guardReason).toContain('agent');
  });

  it('n’arme pas la réponse « campagne multi-techniques » sans entité multi-étapes', () => {
    const none = evaluate(ctx({ kind: 'incident', severity: 'S2', multiStageEntities: 0, agentId: 'ag-7' }));
    expect(none.map((p) => p.id)).not.toContain('pb-multi-stage-campaign');
    const absent = evaluate(ctx({ kind: 'incident', severity: 'S2', agentId: 'ag-7' }));
    expect(absent.map((p) => p.id)).not.toContain('pb-multi-stage-campaign');
  });
});
