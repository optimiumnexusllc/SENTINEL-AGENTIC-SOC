import { afterEach, describe, expect, it, vi } from 'vitest';
import { getAuditTrail } from '@/lib/api';
import type { AuditEntry } from '@/lib/types';

const HTTP_OK = 200;
const HTTP_FORBIDDEN = 403;
const LIMIT = 100;

const ENTRY: AuditEntry = {
  at: '2026-12-26T10:17:04.000Z',
  actor: 'u-alpha',
  action: 'risk_accept',
  target: 'vulnerability',
  detail: { id: 'v1', reason: 'planifié' },
};

describe('client API piste d’audit', () => {
  afterEach(() => vi.restoreAllMocks());

  it('lit la piste et transmet limit + action en query', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ status: HTTP_OK, json: async () => [ENTRY] });
    vi.stubGlobal('fetch', fetchMock);
    const res = await getAuditTrail('jeton', LIMIT, 'risk_accept');
    expect(res).toHaveLength(1);
    expect(res[0]?.action).toBe('risk_accept');
    const [url] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toContain('/v1/audit?');
    expect(String(url)).toContain('limit=100');
    expect(String(url)).toContain('action=risk_accept');
  });

  it('n’ajoute pas de query quand aucun filtre', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ status: HTTP_OK, json: async () => [] });
    vi.stubGlobal('fetch', fetchMock);
    await getAuditTrail('jeton');
    const [url] = fetchMock.mock.calls[0] ?? [];
    expect(String(url).endsWith('/v1/audit')).toBe(true);
  });

  it('lève une erreur sur réponse non OK (403 non-admin)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_FORBIDDEN, json: async () => ({}) }));
    await expect(getAuditTrail('jeton')).rejects.toThrow();
  });
});
