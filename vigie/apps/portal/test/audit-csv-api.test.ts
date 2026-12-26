import { afterEach, describe, expect, it, vi } from 'vitest';
import { getAuditCsv } from '@/lib/api';

const HTTP_OK = 200;
const HTTP_FORBIDDEN = 403;
const LIMIT = 200;
const CSV = 'at,actor,action,target,detail\r\n2026-12-26T10:00:00Z,u-a,risk_accept,vulnerability,"{}"\r\n';

describe('client API export CSV audit', () => {
  afterEach(() => vi.restoreAllMocks());

  it('récupère le CSV en texte et transmet la limite', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ status: HTTP_OK, text: async () => CSV });
    vi.stubGlobal('fetch', fetchMock);
    const csv = await getAuditCsv('jeton', LIMIT);
    expect(csv.startsWith('at,actor,action,target,detail')).toBe(true);
    const [url] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toContain('/v1/audit/export.csv?limit=200');
  });

  it('lève une erreur sur réponse non OK (403 non-admin)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_FORBIDDEN, text: async () => '' }));
    await expect(getAuditCsv('jeton')).rejects.toThrow();
  });
});
