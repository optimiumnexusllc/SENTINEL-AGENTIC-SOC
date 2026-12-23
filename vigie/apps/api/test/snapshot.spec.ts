import { createHmac } from 'node:crypto';
import { canonicalSnapshot, type ArchivalSnapshot } from '../src/platform/snapshot';
import { contentDigest, sealDigest } from '../src/compliance/seal';

const KEY = 'cle-de-sceau-de-test';
const TENANTS = 4;
const ISSUED = 3;
const ARCHIVED = 2;
const ISSUANCES = 5;

const snap = (): ArchivalSnapshot => ({
  generated_at: '2026-12-23T19:00:00.000Z',
  metrics: {
    tenants: TENANTS,
    issued: ISSUED,
    archived: ARCHIVED,
    unarchived: ISSUED - ARCHIVED,
    never_issued: TENANTS - ISSUED,
    issuances: ISSUANCES,
    last_at: '2026-12-23T18:30:00.000Z',
  },
  // volontairement dans le désordre : b avant a.
  unarchived_tenants: [
    { id: 'b-222', slug: 'beta', last_issued_at: '2026-12-20T10:00:00Z', last_signed: true, last_timestamped: false },
    { id: 'a-111', slug: 'alpha', last_issued_at: '2026-12-21T10:00:00Z', last_signed: true, last_timestamped: true },
  ],
});

describe('Instantané probant de la posture d’archivage', () => {
  it('canonicalise de façon déterministe (tenants triés par id)', () => {
    const c = canonicalSnapshot(snap());
    // alpha (a-111) doit précéder beta (b-222) quel que soit l'ordre d'entrée.
    expect(c.indexOf('a-111')).toBeLessThan(c.indexOf('b-222'));
    // même entrée -> même sortie (reproductible).
    expect(canonicalSnapshot(snap())).toBe(c);
  });

  it('produit une empreinte + un sceau vérifiables (HMAC de l’empreinte)', () => {
    const digest = contentDigest(canonicalSnapshot(snap()));
    const seal = sealDigest(digest, KEY);
    expect(seal).toBe(createHmac('sha256', KEY).update(digest, 'utf8').digest('hex'));
  });

  it('dégrade honnêtement : sceau null sans clé', () => {
    const digest = contentDigest(canonicalSnapshot(snap()));
    expect(sealDigest(digest, undefined)).toBeNull();
  });

  it('une altération du contenu change l’empreinte', () => {
    const base = contentDigest(canonicalSnapshot(snap()));
    const tampered = snap();
    tampered.metrics.archived = ARCHIVED + 1; // on prétend un archivé de plus
    expect(contentDigest(canonicalSnapshot(tampered))).not.toBe(base);
  });
});
