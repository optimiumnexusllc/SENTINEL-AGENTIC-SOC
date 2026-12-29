import { describe, expect, it } from 'vitest';
import { buildSparkline } from '@/lib/sparkline';

const W = 240;
const H = 48;
const PAD = 4;
const LOW = 60;
const MID = 80;
const HIGH = 100;
const TWO = 2;
const THREE = 3;

describe('buildSparkline', () => {
  it('rend une série vide sans inventer de points', () => {
    const s = buildSparkline([]);
    expect(s.points).toBe('');
    expect(s.dots).toHaveLength(0);
    expect(s.last).toBeNull();
  });

  it('place un point unique au centre horizontal', () => {
    const s = buildSparkline([MID]);
    expect(s.dots).toHaveLength(1);
    expect(s.dots[0]?.x).toBe(W / TWO);
  });

  it('étale les points de gauche à droite et mappe le score haut en haut (y petit)', () => {
    const s = buildSparkline([LOW, HIGH], W, H);
    expect(s.dots[0]?.x).toBe(PAD); // premier à gauche
    expect(s.dots[1]?.x).toBe(W - PAD); // dernier à droite
    expect(s.dots[1]!.y).toBeLessThan(s.dots[0]!.y); // 100 plus haut que 60
    expect(s.last).toEqual(s.dots[1]);
  });

  it('dessine une ligne médiane quand tous les scores sont égaux (pas de division par zéro)', () => {
    const s = buildSparkline([MID, MID, MID], W, H);
    const ys = s.dots.map((d) => d.y);
    expect(new Set(ys).size).toBe(1);
    expect(ys[0]).toBe(H / TWO);
  });

  it('produit un attribut points utilisable par un polyline', () => {
    const s = buildSparkline([LOW, MID, HIGH]);
    expect(s.points.split(' ')).toHaveLength(THREE);
  });
});
