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

  it('ne déclenche rien sur un constat anodin', () => {
    expect(evaluate(ctx({ kind: 'incident', severity: 'S4' }))).toHaveLength(0);
  });
});
