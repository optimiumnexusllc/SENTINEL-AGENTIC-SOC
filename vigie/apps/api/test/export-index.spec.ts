import { createHmac } from 'node:crypto';
import { buildIndex, type ExportIndexInput } from '../src/platform/export-index';

const KEY = 'cle-de-sceau-de-test';
const SHA256_HEX_LEN = 64;
const REPORTS = 3;

const input = (over: Partial<ExportIndexInput> = {}): ExportIndexInput => ({
  generatedAt: '2026-12-23T20:00:00.000Z',
  tenants: ['beta', 'alpha', 'gamma'], // volontairement désordonnés
  reports: REPORTS,
  hasSnapshot: true,
  snapshotDigest: 'a'.repeat(SHA256_HEX_LEN),
  manifestDigest: 'b'.repeat(SHA256_HEX_LEN),
  ...over,
});

describe('Index d’export signé', () => {
  it('catalogue le contenu avec tenants triés et champs attendus', () => {
    const { indexJson } = buildIndex(input(), KEY);
    const idx = JSON.parse(indexJson.toString()) as { tenants: string[]; reports: number; has_snapshot: boolean; manifest_digest: string };
    expect(idx.tenants).toEqual(['alpha', 'beta', 'gamma']); // triés
    expect(idx.reports).toBe(REPORTS);
    expect(idx.has_snapshot).toBe(true);
    expect(idx.manifest_digest).toBe('b'.repeat(SHA256_HEX_LEN));
  });

  it('scelle l’empreinte du catalogue (HMAC vérifiable) et dégrade sans clé', () => {
    const { indexJson, indexDigest, seal } = buildIndex(input(), KEY);
    const idx = JSON.parse(indexJson.toString()) as { index_digest: string; seal: string; signed: boolean };
    expect(idx.index_digest).toBe(indexDigest);
    expect(seal).toBe(createHmac('sha256', KEY).update(indexDigest, 'utf8').digest('hex'));
    expect(idx.signed).toBe(true);

    const unsigned = buildIndex(input(), undefined);
    expect(unsigned.seal).toBeNull();
    expect((JSON.parse(unsigned.indexJson.toString()) as { signed: boolean }).signed).toBe(false);
  });

  it('distingue l’aperçu léger (manifest_digest null) de l’index embarqué', () => {
    const preview = buildIndex(input({ manifestDigest: null }), KEY);
    const embedded = buildIndex(input(), KEY);
    // manifest_digest différent -> empreinte et sceau différents (artefacts distincts).
    expect(preview.indexDigest).not.toBe(embedded.indexDigest);
    expect((JSON.parse(preview.indexJson.toString()) as { manifest_digest: string | null }).manifest_digest).toBeNull();
  });

  it('est déterministe (mêmes entrées -> même index)', () => {
    expect(buildIndex(input(), KEY).indexJson.equals(buildIndex(input(), KEY).indexJson)).toBe(true);
  });
});
