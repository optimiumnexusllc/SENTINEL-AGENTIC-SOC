import { afterEach, describe, expect, it, vi } from 'vitest';
import { getAcceptedRegister } from '@/lib/api';
import type { AcceptedEntry } from '@/lib/types';

const HTTP_OK = 200;
const HTTP_FORBIDDEN = 403;

const ENTRY: AcceptedEntry = {
  id: '11111111-1111-4111-8111-111111111111',
  cve: 'CVE-2026-1337',
  component: 'openssl',
  accepted_reason: 'correctif planifié',
  accepted_by: 'u-alpha',
  accepted_at: '2026-12-26T09:00:00.000Z',
  accepted_until: '2027-03-26T00:00:00.000Z',
  status: 'active',
};

describe('client API registre des acceptations', () => {
  afterEach(() => vi.restoreAllMocks());

  it('lit le registre du tenant', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ status: HTTP_OK, json: async () => [ENTRY] });
    vi.stubGlobal('fetch', fetchMock);
    const res = await getAcceptedRegister('jeton');
    expect(res).toHaveLength(1);
    expect(res[0]?.status).toBe('active');
    const [url] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toContain('/v1/vulnerabilities/accepted');
  });

  it('lève une erreur sur réponse non OK (pas d’échec silencieux)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_FORBIDDEN, json: async () => ({}) }));
    await expect(getAcceptedRegister('jeton')).rejects.toThrow();
  });
});
