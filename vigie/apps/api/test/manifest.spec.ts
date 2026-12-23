import { createHash, createHmac } from 'node:crypto';
import { buildManifest } from '../src/platform/manifest';
import type { TarEntry } from '../src/platform/tar';

const KEY = 'cle-de-sceau-de-test';
const GEN_AT = '2026-12-23T20:00:00.000Z';

const entries: TarEntry[] = [
  { name: 'reports/beta/releve.pdf', content: Buffer.from('relevé beta') },
  { name: 'reports/alpha/releve.pdf', content: Buffer.from('relevé alpha') },
  { name: 'snapshots/ab12/snapshot.json', content: Buffer.from('{"digest":"ab12"}') },
];

const sha = (b: Buffer): string => createHash('sha256').update(b).digest('hex');

describe('Manifeste d’export signé', () => {
  it('liste chaque fichier avec son empreinte SHA-256 et sa taille, triés par chemin', () => {
    const { manifestJson } = buildManifest(entries, KEY, GEN_AT);
    const m = JSON.parse(manifestJson.toString()) as { files: Array<{ path: string; sha256: string; bytes: number }> };
    expect(m.files.map((f) => f.path)).toEqual([
      'reports/alpha/releve.pdf',
      'reports/beta/releve.pdf',
      'snapshots/ab12/snapshot.json',
    ]);
    const alpha = m.files.find((f) => f.path === 'reports/alpha/releve.pdf')!;
    expect(alpha.sha256).toBe(sha(Buffer.from('relevé alpha')));
    expect(alpha.bytes).toBe(Buffer.from('relevé alpha').length);
  });

  it('scelle l’empreinte du manifeste (HMAC vérifiable) et dégrade sans clé', () => {
    const { manifestJson } = buildManifest(entries, KEY, GEN_AT);
    const m = JSON.parse(manifestJson.toString()) as { manifest_digest: string; seal: string; signed: boolean };
    expect(m.signed).toBe(true);
    expect(m.seal).toBe(createHmac('sha256', KEY).update(m.manifest_digest, 'utf8').digest('hex'));

    const unsigned = JSON.parse(buildManifest(entries, undefined, GEN_AT).manifestJson.toString()) as { seal: string | null; signed: boolean };
    expect(unsigned.seal).toBeNull();
    expect(unsigned.signed).toBe(false);
  });

  it('produit un MANIFEST.sha256 au format sha256sum (deux espaces, vérifiable par -c)', () => {
    const { sha256sums } = buildManifest(entries, KEY, GEN_AT);
    const lines = sha256sums.toString().trimEnd().split('\n');
    expect(lines).toHaveLength(entries.length);
    expect(lines[0]).toBe(`${sha(Buffer.from('relevé alpha'))}  reports/alpha/releve.pdf`);
    lines.forEach((l) => expect(l).toContain('  ')); // double espace = mode binaire sha256sum
  });

  it('est déterministe (mêmes entrées -> même manifeste)', () => {
    expect(buildManifest(entries, KEY, GEN_AT).manifestJson.equals(buildManifest(entries, KEY, GEN_AT).manifestJson)).toBe(true);
  });
});
