import { afterEach, describe, expect, it, vi } from 'vitest';
import { enrollAgent, setProfile } from '@/lib/api';

const HTTP_CREATED = 201;
const HTTP_OK = 200;
const HTTP_FORBIDDEN = 403;
const HTTP_CONFLICT = 409;
const HTTP_BAD_REQUEST = 400;

const FLAGS = { is_manufacturer: true, is_essential_entity: true, is_financial_entity: false };

describe('client API admin (erreurs attendues renvoyées, pas levées)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('enrôle (201 => ok avec statut)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_CREATED, json: async () => ({ status: 'created', agent_id: 'ag-1', asset_id: null }) }));
    const r = await enrollAgent('jeton', { agentId: 'ag-1', assetId: null });
    expect(r).toEqual({ ok: true, status: 'created', agent_id: 'ag-1', asset_id: null });
  });

  it('mappe 409 => conflict et 403 => forbidden à l’enrôlement', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_CONFLICT, json: async () => ({}) }));
    expect(await enrollAgent('jeton', { agentId: 'ag-1', assetId: null })).toEqual({ ok: false, reason: 'conflict' });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_FORBIDDEN, json: async () => ({}) }));
    expect(await enrollAgent('jeton', { agentId: 'ag-1', assetId: null })).toEqual({ ok: false, reason: 'forbidden' });
  });

  it('enregistre le profil (200 => ok) et mappe 400 => bad_request', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_OK, json: async () => ({ ...FLAGS, declared: true }) }));
    const ok = await setProfile('jeton', FLAGS);
    expect(ok.ok).toBe(true);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_BAD_REQUEST, json: async () => ({}) }));
    expect(await setProfile('jeton', FLAGS)).toEqual({ ok: false, reason: 'bad_request' });
  });

  it('envoie la méthode PUT et le corps JSON pour le profil', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ status: HTTP_OK, json: async () => ({ ...FLAGS, declared: true }) });
    vi.stubGlobal('fetch', fetchMock);
    await setProfile('jeton', FLAGS);
    const opts = (fetchMock.mock.calls[0]?.[1] ?? {}) as { method: string; body: string };
    expect(opts.method).toBe('PUT');
    expect(JSON.parse(opts.body)).toEqual(FLAGS);
  });
});
