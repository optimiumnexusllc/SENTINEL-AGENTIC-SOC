import { afterEach, describe, expect, it, vi } from 'vitest';
import { decideAction, getPlaybookRun, listPlaybookRuns } from '@/lib/api';

const HTTP_OK = 200;
const HTTP_CREATED = 201;
const HTTP_NOT_FOUND = 404;
const HTTP_FORBIDDEN = 403;
const HTTP_CONFLICT = 409;

describe('client API SOAR', () => {
  afterEach(() => vi.restoreAllMocks());

  it('liste les runs', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_OK, json: async () => [{ id: 'r1' }] }));
    expect(await listPlaybookRuns('jeton')).toHaveLength(1);
  });

  it('renvoie null si le run est 404 (hors tenant/absent)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_NOT_FOUND, json: async () => ({}) }));
    expect(await getPlaybookRun('jeton', 'r1')).toBeNull();
  });

  it('approuve une action (201 => ok) via POST .../approve', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ status: HTTP_CREATED, json: async () => ({ id: 'a1', state: 'approved' }) });
    vi.stubGlobal('fetch', fetchMock);
    const res = await decideAction('jeton', 'r1', 'a1', true);
    expect(res.ok).toBe(true);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/actions/a1/approve');
    const opts = (fetchMock.mock.calls[0]?.[1] ?? {}) as { method: string };
    expect(opts.method).toBe('POST');
  });

  it('mappe 403 => forbidden et 409 => conflict (erreurs en données)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_FORBIDDEN, json: async () => ({}) }));
    expect(await decideAction('jeton', 'r1', 'a1', true)).toEqual({ ok: false, reason: 'forbidden' });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_CONFLICT, json: async () => ({}) }));
    expect(await decideAction('jeton', 'r1', 'a1', false)).toEqual({ ok: false, reason: 'conflict' });
  });
});
