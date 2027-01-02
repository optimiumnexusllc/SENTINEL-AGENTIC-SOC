import { describe, expect, it } from 'vitest';
import { listCorrelationChains } from '@/lib/correlation-chains';
import { responseForChain } from '@/lib/chain-response';

function chain(id: string) {
  const c = listCorrelationChains().find((x) => x.id === id);
  if (c === undefined) throw new Error(`chaîne inconnue : ${id}`);
  return c;
}

describe('responseForChain', () => {
  it('relie chaque chaîne à réponse à son playbook dédié', () => {
    const cases: ReadonlyArray<readonly [string, string]> = [
      ['foothold', 'pb-foothold'],
      ['defense_evasion', 'pb-defense-evasion'],
      ['exfiltration', 'pb-exfiltration'],
      ['lateral_movement', 'pb-lateral-movement'],
      ['privilege_chain', 'pb-privilege-escalation'],
      ['ransomware', 'pb-ransomware'],
      ['credential', 'pb-credential-access'],
      ['discovery', 'pb-discovery'],
    ];
    cases.forEach(([chainId, playbookId]) => {
      expect(responseForChain(chain(chainId))?.id).toBe(playbookId);
    });
  });

  it('relie l’inhibition de restauration (T1490) au playbook rançongiciel (rule_id partagé)', () => {
    expect(responseForChain(chain('restoration_inhibition'))?.id).toBe('pb-ransomware');
  });

  it('les 9 chaînes ont désormais une réponse dédiée', () => {
    listCorrelationChains().forEach((c) => {
      expect(responseForChain(c)).not.toBeNull();
    });
  });

  it('expose un titre lisible pour la réponse', () => {
    expect(responseForChain(chain('defense_evasion'))?.title.length).toBeGreaterThan(0);
  });
});
