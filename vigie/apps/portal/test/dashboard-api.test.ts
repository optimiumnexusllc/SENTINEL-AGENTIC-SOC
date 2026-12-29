import { afterEach, describe, expect, it, vi } from 'vitest';
import { getDashboardSummary, getDetections, getReportSnapshots, getReportSnapshot, getScoreTrend } from '@/lib/api';

const HTTP_OK = 200;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const TREND_CUR = 84;
const TREND_PREV = 73;
const TREND_DELTA = 11;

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

  it('récupère les détections SENTINEL depuis la bonne route', async () => {
    const body = { at: '2026-12-29T10:00:00.000Z', detections: [{ id: 'i1', ref: 'SENTINEL-T1078-1.2.3.4', severity: 'S1', mitre: 'T1078', source_ip: '1.2.3.4', status: 'open', ack_status: 'on_track', aware_at: null }] };
    const fetchMock = vi.fn().mockResolvedValue({ status: HTTP_OK, json: async () => body });
    vi.stubGlobal('fetch', fetchMock);
    const v = await getDetections('jeton');
    expect(v.detections[0]?.mitre).toBe('T1078');
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/v1/dashboard/detections');
  });

  it('liste les instantanés mensuels du rapport', async () => {
    const body = [{ period: '2026-11', generated_at: '2026-12-01T04:33:00.000Z', grade: 'A', score: 91, digest: 'sha256:aa11bb22cc' }];
    const fetchMock = vi.fn().mockResolvedValue({ status: HTTP_OK, json: async () => body });
    vi.stubGlobal('fetch', fetchMock);
    const s = await getReportSnapshots('jeton');
    expect(s[0]?.period).toBe('2026-11');
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/v1/dashboard/report/snapshots');
  });

  it('renvoie null pour un instantané absent (404) sans lever', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_NOT_FOUND, json: async () => ({}) }));
    await expect(getReportSnapshot('jeton', '2020-01')).resolves.toBeNull();
  });

  it('récupère la tendance de la note depuis la bonne route', async () => {
    const body = { current_score: TREND_CUR, previous_score: TREND_PREV, previous_period: '2026-11', delta: TREND_DELTA, direction: 'up' };
    const fetchMock = vi.fn().mockResolvedValue({ status: HTTP_OK, json: async () => body });
    vi.stubGlobal('fetch', fetchMock);
    const t = await getScoreTrend('jeton');
    expect(t.direction).toBe('up');
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/v1/dashboard/trend');
  });
});
