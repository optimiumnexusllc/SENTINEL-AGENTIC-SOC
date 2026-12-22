import { afterEach, describe, expect, it, vi } from 'vitest';
import { getBillingPlan, getUsage, usagePath } from '@/lib/api';

const HTTP_OK = 200;
const HTTP_NOT_FOUND = 404;
const HTTP_FORBIDDEN = 403;

const BASE_CENTS = 10000;
const INCIDENT_RATE = 500;
const AGENT_RATE = 200;
const VULN_RATE = 50;
const PLAN = {
  currency: 'EUR',
  base_cents: BASE_CENTS,
  incident_rate_cents: INCIDENT_RATE,
  agent_rate_cents: AGENT_RATE,
  vuln_rate_cents: VULN_RATE,
  updated_at: '2026-06-01T00:00:00Z',
};

describe('client API facturation', () => {
  afterEach(() => vi.restoreAllMocks());

  it('encode la période dans l’URL d’usage', () => {
    expect(usagePath('2026-06')).toBe('/v1/billing/usage?period=2026-06');
  });

  it('récupère le relevé (200)', async () => {
    const body = { period: '2026-06', priced: false, quantities: { incidents: 1, agents: 0, vulnerabilities: 0 } };
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_OK, json: async () => body }));
    expect(await getUsage('jeton', '2026-06')).toEqual(body);
  });

  it('lève sur non-2xx au relevé (pas d’échec silencieux)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_FORBIDDEN, json: async () => ({}) }));
    await expect(getUsage('jeton', '2026-06')).rejects.toThrow('403');
  });

  it('renvoie null quand aucune grille (404), l’objet sinon', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_NOT_FOUND, json: async () => ({}) }));
    expect(await getBillingPlan('jeton')).toBeNull();
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_OK, json: async () => PLAN }));
    expect(await getBillingPlan('jeton')).toEqual(PLAN);
  });
});
