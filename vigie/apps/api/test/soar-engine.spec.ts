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

  it('ne déclenche rien sur un constat anodin', () => {
    expect(evaluate(ctx({ kind: 'incident', severity: 'S4' }))).toHaveLength(0);
  });
});
