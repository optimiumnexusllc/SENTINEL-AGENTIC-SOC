import { afterEach, describe, expect, it, vi } from 'vitest';
import { recomputeVulnerabilities } from '@/lib/api';

const HTTP_OK = 200;
const HTTP_FORBIDDEN = 403;
const CHANGED = 2;
const STALE = 1;

describe('client API recompute', () => {
  afterEach(() => vi.restoreAllMocks());

  it('poste le recalcul et renvoie les compteurs (dont stale_cti)', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ status: HTTP_OK, json: async () => ({ recomputed: CHANGED, changed: CHANGED, stale_cti: STALE }) });
    vi.stubGlobal('fetch', fetchMock);
    const res = await recomputeVulnerabilities('jeton');
    expect(res).toEqual({ ok: true, recomputed: CHANGED, changed: CHANGED, staleCti: STALE });
    const [url, opts] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toContain('/v1/vulnerabilities/recompute');
    expect((opts as { method: string }).method).toBe('POST');
  });

  it('mappe 403 en erreur de rôle (donnée, pas exception)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_FORBIDDEN, json: async () => ({}) }));
    expect(await recomputeVulnerabilities('jeton')).toEqual({ ok: false, reason: 'forbidden' });
  });
});
