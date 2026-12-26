import { afterEach, describe, expect, it, vi } from 'vitest';
import { getIncidentSlaSummary, acknowledgeIncident } from '@/lib/api';
import type { IncidentSlaSummary } from '@/lib/types';

const HTTP_OK = 200;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const OPEN = 4;
const OVERDUE = 1;
const ACKED = 2;
const ID = '11111111-1111-4111-8111-111111111111';

const SUMMARY: IncidentSlaSummary = {
  at: '2026-12-26T12:00:00.000Z',
  open: OPEN,
  overdue: OVERDUE,
  due_soon: 1,
  acknowledged: ACKED,
  by_severity: { S1: { open: OVERDUE, overdue: OVERDUE }, S2: { open: 1, overdue: 0 }, S3: { open: 0, overdue: 0 }, S4: { open: 0, overdue: 0 } },
};

describe('client API SLA incidents', () => {
  afterEach(() => vi.restoreAllMocks());

  it('lit le résumé SLA d’acquittement', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ status: HTTP_OK, json: async () => SUMMARY });
    vi.stubGlobal('fetch', fetchMock);
    const res = await getIncidentSlaSummary('jeton');
    expect(res.overdue).toBe(OVERDUE);
    const [url] = fetchMock.mock.calls[0] ?? [];
    expect(String(url)).toContain('/v1/incidents/sla');
  });

  it('acquitte un incident et mappe 404 sans fuite', async () => {
    const okMock = vi.fn().mockResolvedValue({ status: HTTP_OK, json: async () => ({ acknowledged: true }) });
    vi.stubGlobal('fetch', okMock);
    expect(await acknowledgeIncident('jeton', ID)).toEqual({ ok: true });
    const [url, init] = okMock.mock.calls[0] ?? [];
    expect(String(url)).toContain(`/v1/incidents/${ID}/ack`);
    expect(init.method).toBe('POST');

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_NOT_FOUND, json: async () => ({}) }));
    expect(await acknowledgeIncident('jeton', ID)).toEqual({ ok: false, reason: 'not_found' });
  });

  it('mappe 403 (non-responder)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_FORBIDDEN, json: async () => ({}) }));
    expect(await acknowledgeIncident('jeton', ID)).toEqual({ ok: false, reason: 'forbidden' });
  });
});
