import { afterEach, describe, expect, it, vi } from 'vitest';
import { getDashboardSummary } from '@/lib/api';

const HTTP_OK = 200;
const HTTP_FORBIDDEN = 403;

describe('client API tableau de bord', () => {
  afterEach(() => vi.restoreAllMocks());

  it('récupère le résumé avec le jeton', async () => {
    const body = { incidents: { total: 1, by_severity: { S1: 1 } }, vulnerabilities: { total: 0, by_band: {} }, playbooks: { runs: 1, pending_approvals: 1 }, posture: { verdict: 'ok', sla_overdue: 0, incidents_overdue: 0, findings: [] } };
    const fetchMock = vi.fn().mockResolvedValue({ status: HTTP_OK, json: async () => body });
    vi.stubGlobal('fetch', fetchMock);
    const s = await getDashboardSummary('jeton');
    expect(s.incidents.total).toBe(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/v1/dashboard/summary');
  });

  it('lève sur réponse non 2xx (pas d’échec silencieux)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_FORBIDDEN, json: async () => ({}) }));
    await expect(getDashboardSummary('jeton')).rejects.toThrow('403');
  });
});
