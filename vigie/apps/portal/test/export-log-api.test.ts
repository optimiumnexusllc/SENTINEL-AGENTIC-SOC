import { afterEach, describe, expect, it, vi } from 'vitest';
import { getExportLogVerify, getExportLogHead, anchorExportLog, getAnchorHistory, fetchArchiveExport } from '@/lib/api';
import type { ChainVerifyResult, ExportLogHead, AnchorResult, AnchorLogEntry } from '@/lib/types';

const HTTP_OK = 200;
const HTTP_FORBIDDEN = 403;

const TOTAL_LINKS = 4;
const CHECKED_BEFORE_BREAK = 2;

const INTACT: ChainVerifyResult = { ok: true, checked: TOTAL_LINKS, total: TOTAL_LINKS, broken_at: null, reason: null };
const BROKEN: ChainVerifyResult = { ok: false, checked: CHECKED_BEFORE_BREAK, total: TOTAL_LINKS, broken_at: '3', reason: 'entry_hash mismatch' };
const HEAD: ExportLogHead = {
  head_hash: 'abc123',
  count: TOTAL_LINKS,
  last_id: '4',
  algorithm: 'sha256 + hmac-sha256',
  signed: true,
  seal: 'deadbeef',
  key_id: 'abcd1234abcd1234',
  timestamped: true,
  timestamp_token: 'AAAA',
  at: '2026-12-24T07:00:00.000Z',
};

describe('client API registre des exports', () => {
  afterEach(() => vi.restoreAllMocks());

  it('relaie un état de chaîne intègre', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_OK, json: async () => INTACT }));
    const res = await getExportLogVerify('jeton');
    expect(res.ok).toBe(true);
    expect(res.checked).toBe(res.total);
  });

  it('relaie un état de chaîne rompue sans le travestir', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_OK, json: async () => BROKEN }));
    const res = await getExportLogVerify('jeton');
    expect(res.ok).toBe(false);
    expect(res.broken_at).toBe('3');
  });

  it('cible la route verify et porte le jeton', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ status: HTTP_OK, json: async () => INTACT });
    vi.stubGlobal('fetch', fetchMock);
    await getExportLogVerify('jeton');
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/v1/platform/compliance/export-log/verify');
    const opts = (fetchMock.mock.calls[0]?.[1] ?? {}) as { headers: Record<string, string> };
    expect(opts.headers.Authorization).toContain('jeton');
  });

  it('relaie la tête scellée + horodatée', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_OK, json: async () => HEAD }));
    const res = await getExportLogHead('jeton');
    expect(res.head_hash).toBe('abc123');
    expect(res.signed).toBe(true);
    expect(res.timestamped).toBe(true);
  });

  it('propage une erreur amont (403 rôle non-plateforme) plutôt que de la masquer', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ status: HTTP_FORBIDDEN, json: async () => ({}) }));
    await expect(getExportLogVerify('jeton')).rejects.toThrow();
  });

  it('ancre la tête en POST et relaie le résultat (dégradation honnête : archived=false)', async () => {
    const anchorBody: AnchorResult = { ...HEAD, archived: false, key: null };
    const fetchMock = vi.fn().mockResolvedValue({ status: HTTP_OK, json: async () => anchorBody });
    vi.stubGlobal('fetch', fetchMock);
    const res = await anchorExportLog('jeton');
    expect(res.archived).toBe(false);
    expect(res.head_hash).toBe('abc123');
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/v1/platform/compliance/export-log/anchor');
    const opts = (fetchMock.mock.calls[0]?.[1] ?? {}) as { method: string };
    expect(opts.method).toBe('POST');
  });

  it('relaie l’historique des ancrages (plus récents d’abord)', async () => {
    const entries: AnchorLogEntry[] = [
      { id: '2', head_hash: 'abc123', archived: true, object_key: 'anchors/abc123/head.json', signed: true, timestamped: true, at: '2026-12-24T12:00:00.000Z' },
    ];
    const fetchMock = vi.fn().mockResolvedValue({ status: HTTP_OK, json: async () => entries });
    vi.stubGlobal('fetch', fetchMock);
    const res = await getAnchorHistory('jeton');
    expect(res).toHaveLength(1);
    expect(res[0]?.archived).toBe(true);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/v1/platform/compliance/export-log/anchors');
  });

  it('récupère le bundle d’audit et renvoie la Response amont (binaire)', async () => {
    const upstream = { status: HTTP_OK, headers: new Headers({ 'content-type': 'application/gzip' }), body: null } as unknown as Response;
    const fetchMock = vi.fn().mockResolvedValue(upstream);
    vi.stubGlobal('fetch', fetchMock);
    const res = await fetchArchiveExport('jeton');
    expect(res).toBe(upstream);
    expect(String(fetchMock.mock.calls[0]?.[0])).toContain('/v1/platform/compliance/archive-export');
  });
});
