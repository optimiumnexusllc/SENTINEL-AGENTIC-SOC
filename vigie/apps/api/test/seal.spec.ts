import { canonicalize, sealDigest } from '../src/dashboard/seal';

const ONE = 1;
const TWO = 2;
const SCORE = 91;

describe('seal (scellement des instantanés)', () => {
  it('canonicalise indépendamment de l’ordre des clés', () => {
    expect(canonicalize({ b: ONE, a: TWO })).toBe(canonicalize({ a: TWO, b: ONE }));
    expect(canonicalize({ a: TWO, b: ONE })).toBe('{"a":2,"b":1}');
  });

  it('préserve l’ordre des tableaux et descend récursivement', () => {
    expect(canonicalize({ x: [{ k: ONE, j: TWO }], y: null })).toBe('{"x":[{"j":2,"k":1}],"y":null}');
  });

  it('produit un condensat sha256 stable, insensible à l’ordre des clés', () => {
    const a = sealDigest({ grade: 'A', score: SCORE, items: [ONE, TWO] });
    const b = sealDigest({ items: [ONE, TWO], score: SCORE, grade: 'A' });
    expect(a).toBe(b);
    expect(a.startsWith('sha256:')).toBe(true);
  });

  it('change de condensat dès qu’un contenu change', () => {
    expect(sealDigest({ grade: 'A' })).not.toBe(sealDigest({ grade: 'B' }));
    expect(sealDigest({ a: [ONE, TWO] })).not.toBe(sealDigest({ a: [TWO, ONE] })); // ordre de tableau significatif
  });
});
