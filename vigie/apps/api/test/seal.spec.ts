import { createHmac } from 'node:crypto';
import { buildSeal, canonicalContent, contentDigest, sealDigest, keyFingerprint } from '../src/compliance/seal';
import type { ComplianceMatrix } from '../src/compliance/compliance.service';

function matrix(declared: boolean): ComplianceMatrix {
  return {
    declared,
    profile: { is_manufacturer: true, is_essential_entity: false, is_financial_entity: false },
    regimes: [
      {
        id: 'cra-14',
        framework: 'CRA',
        article: 'art. 14',
        title: 'Signalement fabricant',
        url: 'https://eur-lex.europa.eu/eli/reg/2024/2847/oj#art_14',
        trigger: 'manufacturer',
        basis: 'fabricant',
        deadlines: [{ label: 'Alerte', within: '<= 24 h' }],
        applicable: declared,
      },
    ],
  };
}

describe('Scellement du relevé (primitives pures)', () => {
  it('empreinte déterministe et sensible au contenu', () => {
    const a = contentDigest(canonicalContent(matrix(true), 'tenant-1'));
    const again = contentDigest(canonicalContent(matrix(true), 'tenant-1'));
    const other = contentDigest(canonicalContent(matrix(true), 'tenant-2'));
    const undeclared = contentDigest(canonicalContent(matrix(false), 'tenant-1'));
    expect(a).toBe(again); // stable
    expect(a).not.toBe(other); // le tenant entre dans l'empreinte
    expect(a).not.toBe(undeclared); // le contenu (régimes applicables) aussi
  });

  it('sceau = HMAC-SHA256 de l’empreinte avec la clé', () => {
    const digest = contentDigest(canonicalContent(matrix(true), 'tenant-1'));
    const expected = createHmac('sha256', 'cle-test').update(digest, 'utf8').digest('hex');
    expect(sealDigest(digest, 'cle-test')).toBe(expected);
  });

  it('non scellé sans clé', () => {
    const SHA256_HEX_LEN = 64;
    const seal = buildSeal(matrix(true), 'tenant-1', undefined);
    expect(seal.signed).toBe(false);
    expect(seal.seal).toBeNull();
    expect(seal.digest).toHaveLength(SHA256_HEX_LEN);
  });

  it('empreinte de clé (key_id) : stable, courte, distincte par clé, nulle sans clé', () => {
    const KEY_ID_LEN = 16;
    const a = keyFingerprint('cle-v1');
    const b = keyFingerprint('cle-v2');
    expect(a).toHaveLength(KEY_ID_LEN);
    expect(a).toBe(keyFingerprint('cle-v1')); // déterministe
    expect(a).not.toBe(b); // versionne après rotation
    expect(keyFingerprint(undefined)).toBeNull();
  });
});
