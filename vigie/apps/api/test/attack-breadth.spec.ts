import { summarizeAttackBreadth, type BreadthDetection } from '../src/dashboard/attack-breadth';

const NOW = Date.parse('2027-01-01T12:00:00.000Z');
const MS_PER_DAY = 86_400_000;
const ONE = 1;
const TWO = 2;
const THREE = 3;

function ago(days: number): string {
  return new Date(NOW - days * MS_PER_DAY).toISOString();
}

function det(mitre: string | null, sourceIp: string | null, awareAt: string | null): BreadthDetection {
  return { mitre, sourceIp, aware_at: awareAt };
}

describe('summarizeAttackBreadth', () => {
  it('signale une entité frappée par ≥ 3 techniques distinctes', () => {
    const b = summarizeAttackBreadth([
      det('T1078', '203.0.113.7', ago(THREE)),
      det('T1068', '203.0.113.7', ago(TWO)),
      det('T1021', '203.0.113.7', ago(ONE)),
    ]);
    expect(b.count).toBe(ONE);
    const c = b.campaigns[0];
    expect(c.entity).toBe('203.0.113.7');
    expect(c.stageCount).toBe(THREE);
    expect(c.multiStage).toBe(true);
    expect(c.techniques).toEqual(['T1021', 'T1068', 'T1078']);
    expect(c.span_days).toBe(TWO);
  });

  it('ignore une entité sous le seuil (2 techniques)', () => {
    const b = summarizeAttackBreadth([
      det('T1078', '198.51.100.9', ago(TWO)),
      det('T1068', '198.51.100.9', ago(ONE)),
    ]);
    expect(b.count).toBe(0);
  });

  it('compte une technique répétée (et ses sous-techniques) une seule fois', () => {
    const b = summarizeAttackBreadth([
      det('T1110.001', '203.0.113.8', ago(THREE)),
      det('T1110.003', '203.0.113.8', ago(TWO)),
      det('T1078', '203.0.113.8', ago(ONE)),
    ]);
    // Deux sous-techniques de T1110 = une technique parente -> seulement 2 étapes -> sous le seuil.
    expect(b.count).toBe(0);
  });

  it('sépare les entités (IP source) distinctes', () => {
    const b = summarizeAttackBreadth([
      det('T1078', 'a', ago(ONE)), det('T1068', 'a', ago(ONE)), det('T1021', 'a', ago(ONE)),
      det('T1078', 'b', ago(ONE)),
    ]);
    expect(b.count).toBe(ONE);
    expect(b.campaigns[0].entity).toBe('a');
  });

  it('ignore les détections sans technique ou sans entité', () => {
    const b = summarizeAttackBreadth([
      det(null, 'x', ago(ONE)),
      det('T1078', null, ago(ONE)),
    ]);
    expect(b.count).toBe(0);
  });
});
