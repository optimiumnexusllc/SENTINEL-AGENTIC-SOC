import { describe, expect, it } from 'vitest';
import { listCorrelationChains, chainCount } from '@/lib/correlation-chains';

const EXPECTED_CHAINS = 8;

describe('correlation-chains', () => {
  it('expose les 8 chaînes de corrélation', () => {
    expect(chainCount()).toBe(EXPECTED_CHAINS);
    expect(listCorrelationChains()).toHaveLength(EXPECTED_CHAINS);
  });

  it('chaque chaîne est bien formée (technique, tactique, criticité)', () => {
    listCorrelationChains().forEach((c) => {
      expect(c.technique.startsWith('T1')).toBe(true);
      expect(c.tactic.startsWith('TA')).toBe(true);
      expect(['high', 'critical']).toContain(c.severity);
      expect(c.label.length).toBeGreaterThan(0);
    });
  });

  it('est ordonnée selon la kill-chain (persistance avant impact)', () => {
    const ids = listCorrelationChains().map((c) => c.id);
    expect(ids.indexOf('foothold')).toBeLessThan(ids.indexOf('ransomware'));
    expect(ids.indexOf('defense_evasion')).toBeLessThan(ids.indexOf('exfiltration'));
  });

  it('couvre les chaînes clés par identifiant', () => {
    const ids = listCorrelationChains().map((c) => c.id);
    ['credential', 'foothold', 'defense_evasion', 'lateral_movement', 'exfiltration', 'ransomware'].forEach((id) => {
      expect(ids).toContain(id);
    });
  });
});
