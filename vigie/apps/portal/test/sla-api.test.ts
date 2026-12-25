import { afterEach, describe, expect, it, vi } from 'vitest';
import { getSlaSummary } from '@/lib/api';
import type { SlaSummary } from '@/lib/types';

const HTTP_OK = 200;
const HTTP_ERROR = 502;
const OPEN = 5;
const OVERDUE = 2;

const SUMMARY: SlaSummary = {
  at: '2026-12-25T12:00:00.000Z',
  open: OPEN,
  overdue: OVERDUE,
  due_soon: 1,
  on_track: OPEN - OVERDUE - 1,
  by_band: { P1: { open: OVERDUE, overdue: 1 }, P2: { open: 1, overdue: 1 }, P3: { open: 0, overdue: 0 }, P4: { open: 0, overdue: 0 } },
};

describe('client API résumé SLA', () => {
  afterEach(() => vi.restoreAllMocks());

  it('lit le résumé SLA du tenant', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ status: HTTP_OK, json: async () => SUMMARY });
    vi.stubGlobal('fetch', fetchMock);
    const res = await getSlaSummary('jeton');
    expect(res.overdue).toBe(OVERDUE);
    expect(res.by_band.P1?.overdue).toBe(1);
    const [url] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toContain('/v1/vulnerabilities/sla');
  });

  it('lève une erreur sur réponse non OK (pas d’échec silencieux)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_ERROR, json: async () => ({}) }));
    await expect(getSlaSummary('jeton')).rejects.toThrow();
  });
});
