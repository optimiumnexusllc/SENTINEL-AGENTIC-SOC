import { afterEach, describe, expect, it, vi } from 'vitest';
import { createTenant, listTenants } from '@/lib/api';

const HTTP_CREATED = 201;
const HTTP_OK = 200;
const HTTP_FORBIDDEN = 403;
const HTTP_CONFLICT = 409;
const HTTP_BAD_REQUEST = 400;

const CREATED_BODY = {
  id: 'id-1',
  slug: 'acme',
  name: 'Acme',
  provisioning: { idp: 'keycloak', realm: 'vigie', tenant_claim: 'id-1', note: 'créer le premier admin' },
};

describe('client API onboarding (erreurs attendues renvoyées, pas levées)', () => {
  afterEach(() => vi.restoreAllMocks());

  it('crée un tenant (201 => ok avec descripteur de provisioning)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_CREATED, json: async () => CREATED_BODY }));
    const r = await createTenant('jeton', { slug: 'acme', name: 'Acme', profile: null });
    expect(r).toEqual({ ok: true, tenant: CREATED_BODY });
  });

  it('mappe 409 => conflict et 403 => forbidden', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_CONFLICT, json: async () => ({}) }));
    expect(await createTenant('jeton', { slug: 'acme', name: 'Acme', profile: null })).toEqual({ ok: false, reason: 'conflict' });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_FORBIDDEN, json: async () => ({}) }));
    expect(await createTenant('jeton', { slug: 'acme', name: 'Acme', profile: null })).toEqual({ ok: false, reason: 'forbidden' });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_BAD_REQUEST, json: async () => ({}) }));
    expect(await createTenant('jeton', { slug: 'acme', name: 'Acme', profile: null })).toEqual({ ok: false, reason: 'bad_request' });
  });

  it('joint le profil au corps seulement s’il est fourni', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ status: HTTP_CREATED, json: async () => CREATED_BODY });
    vi.stubGlobal('fetch', fetchMock);
    const flags = { is_manufacturer: false, is_essential_entity: true, is_financial_entity: false };
    await createTenant('jeton', { slug: 'acme', name: 'Acme', profile: flags });
    const opts = (fetchMock.mock.calls[0]?.[1] ?? {}) as { method: string; body: string };
    expect(opts.method).toBe('POST');
    expect(JSON.parse(opts.body)).toEqual({ slug: 'acme', name: 'Acme', profile: flags });

    const fetchMock2 = vi.fn().mockResolvedValue({ status: HTTP_CREATED, json: async () => CREATED_BODY });
    vi.stubGlobal('fetch', fetchMock2);
    await createTenant('jeton', { slug: 'acme', name: 'Acme', profile: null });
    const body2 = JSON.parse(((fetchMock2.mock.calls[0]?.[1] ?? {}) as { body: string }).body) as Record<string, unknown>;
    expect('profile' in body2).toBe(false);
  });

  it('listTenants lève sur réponse non 2xx (pas d’échec silencieux)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_FORBIDDEN, json: async () => ({}) }));
    await expect(listTenants('jeton')).rejects.toThrow('403');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_OK, json: async () => [CREATED_BODY] }));
    expect(await listTenants('jeton')).toHaveLength(1);
  });
});
