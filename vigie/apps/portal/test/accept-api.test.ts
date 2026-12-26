import { afterEach, describe, expect, it, vi } from 'vitest';
import { acceptVulnerability } from '@/lib/api';

const HTTP_OK = 200;
const HTTP_BAD_REQUEST = 400;
const HTTP_NOT_FOUND = 404;
const ID = '11111111-1111-4111-8111-111111111111';
const UNTIL = '2027-03-26T00:00:00.000Z';
const REASON = 'correctif planifié au prochain cycle';

describe('client API acceptation de risque', () => {
  afterEach(() => vi.restoreAllMocks());

  it('poste la justification et l’échéance, renvoie ok', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ status: HTTP_OK, json: async () => ({ state: 'accepted' }) });
    vi.stubGlobal('fetch', fetchMock);
    const res = await acceptVulnerability('jeton', ID, REASON, UNTIL);
    expect(res.ok).toBe(true);
    const [url, init] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toContain(`/v1/vulnerabilities/${ID}/accept`);
    expect(JSON.parse(String(init.body))).toEqual({ reason: REASON, until: UNTIL });
  });

  it('mappe 400 en refus de validation', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_BAD_REQUEST, json: async () => ({}) }));
    const res = await acceptVulnerability('jeton', ID, 'x', UNTIL);
    expect(res).toEqual({ ok: false, reason: 'bad_request' });
  });

  it('mappe 404 (hors tenant / inconnu) sans fuite', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_NOT_FOUND, json: async () => ({}) }));
    const res = await acceptVulnerability('jeton', ID, REASON, UNTIL);
    expect(res).toEqual({ ok: false, reason: 'not_found' });
  });
});
