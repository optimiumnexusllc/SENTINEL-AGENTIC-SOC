import { describe, expect, it } from 'vitest';
import { detectionMaturity } from '@/lib/detection-maturity';
import attackCapability from '@/lib/attack-capability.json';

describe('detectionMaturity', () => {
  it('reflète le résumé du catalogue exporté (source unique)', () => {
    const m = detectionMaturity();
    const s = attackCapability.summary;
    expect(m.techniquesTotal).toBe(s.techniques_total);
    expect(m.tacticsCovered).toBe(s.tactics_covered);
    expect(m.tacticsTotal).toBe(s.tactics_total);
    expect(m.techniquesWithPlaybook).toBe(s.techniques_with_playbook);
    expect(m.detectionOnly).toBe(s.detection_only);
  });

  it('expose les tactiques aveugles avec leur libellé (honnêteté)', () => {
    const m = detectionMaturity();
    expect(m.blind.map((b) => b.id).sort()).toEqual([...attackCapability.summary.blind_tactics].sort());
    m.blind.forEach((b) => expect(b.label.length).toBeGreaterThan(0));
  });

  it('dégage la tactique la moins détectable (non aveugle) comme priorité', () => {
    const m = detectionMaturity();
    const nonBlind = attackCapability.by_tactic.filter((t) => t.techniques > 0);
    const min = Math.min(...nonBlind.map((t) => t.techniques));
    expect(m.leastDetectable).not.toBeNull();
    expect(m.leastDetectable?.techniques).toBe(min);
  });
});
