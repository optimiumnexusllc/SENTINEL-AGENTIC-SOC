import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  authHeaders,
  getNotification,
  isOk,
  listIncidents,
  listVulnerabilities,
  notificationPath,
  vulnerabilitiesPath,
} from '@/lib/api';

const HTTP_OK = 200;
const HTTP_FORBIDDEN = 403;
const HTTP_NOT_FOUND = 404;
const SAMPLE_SCORE = 90;

describe('client API', () => {
  afterEach(() => vi.restoreAllMocks());

  it('construit le chemin, avec filtre de bande optionnel', () => {
    expect(vulnerabilitiesPath()).toBe('/v1/vulnerabilities');
    expect(vulnerabilitiesPath('P1')).toBe('/v1/vulnerabilities?band=P1');
  });

  it('ne met jamais le tenant dans l’URL ni les en-têtes (porté par le jeton)', () => {
    const headers = authHeaders('jeton-abc');
    expect(headers.Authorization).toBe('Bearer jeton-abc');
    expect(JSON.stringify(headers)).not.toContain('tenant');
    expect(vulnerabilitiesPath('P2')).not.toContain('tenant');
  });

  it('classe correctement les statuts', () => {
    expect(isOk(HTTP_OK)).toBe(true);
    expect(isOk(HTTP_FORBIDDEN)).toBe(false);
  });

  it('récupère les vulnérabilités avec le jeton en Bearer', async () => {
    const payload = [{ id: '1', cve: 'CVE-2026-1', component: 'openssl', band: 'P1', priority_score: SAMPLE_SCORE, sla_due: null, status: 'open' }];
    const fetchMock = vi.fn().mockResolvedValue({ status: HTTP_OK, json: async () => payload });
    vi.stubGlobal('fetch', fetchMock);
    const items = await listVulnerabilities('jeton-xyz');
    expect(items).toHaveLength(1);
    const call = fetchMock.mock.calls[0];
    expect(call).toBeDefined();
    const opts = (call?.[1] ?? {}) as { headers: Record<string, string> };
    expect(opts.headers.Authorization).toBe('Bearer jeton-xyz');
  });

  it('lève sur réponse non 2xx (pas d’échec silencieux)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_FORBIDDEN, json: async () => ({}) }));
    await expect(listVulnerabilities('jeton')).rejects.toThrow('403');
  });

  it('construit le chemin de notification (id encodé)', () => {
    expect(notificationPath('abc 1')).toBe('/v1/incidents/abc%201/notification');
  });

  it('liste les incidents avec le jeton', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ status: HTTP_OK, json: async () => [{ id: 'i1' }] });
    vi.stubGlobal('fetch', fetchMock);
    const items = await listIncidents('jeton');
    expect(items).toHaveLength(1);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/v1/incidents');
  });

  it('renvoie null quand la notification est 404 (hors tenant ou absente)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_NOT_FOUND, json: async () => ({}) }));
    expect(await getNotification('jeton', 'i1')).toBeNull();
  });

  it('renvoie le dossier quand présent', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_OK, json: async () => ({ incident_ref: 'WZ-1', regimes: [] }) }));
    const d = await getNotification('jeton', 'i1');
    expect(d?.incident_ref).toBe('WZ-1');
  });
});
