import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { LogIntegrity } from '@/components/LogIntegrity';
import type { ChainVerifyResult, ExportLogHead, AnchorResult, PostureReport } from '@/lib/types';

const HTTP_OK = 200;
const HTTP_FORBIDDEN = 403;
const TOTAL_LINKS = 4;
const CHECKED_BEFORE_BREAK = 2;
const THRESHOLD_SECONDS = 172800;

const okResponse = (body: unknown): Response => ({ ok: true, status: HTTP_OK, json: async () => body }) as Response;
const errResponse = (): Response => ({ ok: false, status: HTTP_FORBIDDEN, json: async () => ({}) }) as Response;

const HEAD: ExportLogHead = {
  head_hash: '0123456789abcdef0123456789abcdef',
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

function routeMock(
  verify: Response | null,
  head: Response,
  anchor?: Response,
  anchors?: Response,
  posture?: Response,
): (path: string) => Promise<Response> {
  const byVerify = (): Promise<Response> => (verify === null ? Promise.reject(new Error('down')) : Promise.resolve(verify));
  const byAnchor = (): Promise<Response> => (anchor === undefined ? Promise.reject(new Error('no anchor')) : Promise.resolve(anchor));
  const byAnchors = (): Promise<Response> => (anchors === undefined ? Promise.reject(new Error('no anchors')) : Promise.resolve(anchors));
  const byPosture = (): Promise<Response> => (posture === undefined ? Promise.reject(new Error('no posture')) : Promise.resolve(posture));
  const dispatch: Record<string, () => Promise<Response>> = {
    '/api/export-log-verify': byVerify,
    '/api/export-log-head': () => Promise.resolve(head),
    '/api/export-log-anchor': byAnchor,
    '/api/export-log-anchors': byAnchors,
    '/api/compliance-posture': byPosture,
  };
  return (path: string): Promise<Response> => (dispatch[path] ?? ((): Promise<Response> => Promise.reject(new Error('404'))))();
}

describe('LogIntegrity', () => {
  afterEach(() => vi.restoreAllMocks());

  it('affiche la chaîne intègre et la tête scellée + horodatée', async () => {
    const intact: ChainVerifyResult = { ok: true, checked: TOTAL_LINKS, total: TOTAL_LINKS, broken_at: null, reason: null };
    vi.stubGlobal('fetch', vi.fn((p: string) => routeMock(okResponse(intact), okResponse(HEAD))(p)));
    render(<LogIntegrity />);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Chaîne intègre'));
    expect(screen.getByText('Télécharger head.json à ancrer')).toBeInTheDocument();
    expect(screen.getByText("Exporter le bundle d'audit (tar.gz)")).toBeInTheDocument();
  });

  it('signale une chaîne ROMPUE en role=alert, sans la travestir', async () => {
    const broken: ChainVerifyResult = { ok: false, checked: CHECKED_BEFORE_BREAK, total: TOTAL_LINKS, broken_at: '3', reason: 'entry_hash mismatch' };
    vi.stubGlobal('fetch', vi.fn((p: string) => routeMock(okResponse(broken), okResponse(HEAD))(p)));
    render(<LogIntegrity />);
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('ROMPUE'));
  });

  it('dégradation honnête : verify en échec n’affiche jamais un faux « intègre »', async () => {
    vi.stubGlobal('fetch', vi.fn((p: string) => routeMock(null, okResponse(HEAD))(p)));
    render(<LogIntegrity />);
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('indisponible'));
    const hasIntact = (content: string): boolean => content.includes('Chaîne intègre');
    expect(screen.queryByText(hasIntact)).not.toBeInTheDocument();
  });

  it('affiche une erreur globale si les deux appels échouent', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(errResponse()));
    render(<LogIntegrity />);
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Supervision indisponible'));
  });

  it('affiche le dernier ancrage depuis l’historique', async () => {
    const intact: ChainVerifyResult = { ok: true, checked: TOTAL_LINKS, total: TOTAL_LINKS, broken_at: null, reason: null };
    const history = [
      { id: '1', head_hash: 'abc', archived: true, object_key: 'anchors/abc/head.json', signed: true, timestamped: true, at: '2026-12-24T12:00:00.000Z' },
    ];
    vi.stubGlobal('fetch', vi.fn((p: string) => routeMock(okResponse(intact), okResponse(HEAD), undefined, okResponse(history))(p)));
    render(<LogIntegrity />);
    const hasLast = (content: string): boolean => content.includes('Dernier ancrage');
    await waitFor(() => expect(screen.getByText(hasLast)).toBeInTheDocument());
  });

  it('ancre la tête et signale honnêtement un coffre non configuré (archived=false)', async () => {
    const intact: ChainVerifyResult = { ok: true, checked: TOTAL_LINKS, total: TOTAL_LINKS, broken_at: null, reason: null };
    const anchorBody: AnchorResult = { ...HEAD, archived: false, key: null };
    vi.stubGlobal('fetch', vi.fn((p: string) => routeMock(okResponse(intact), okResponse(HEAD), okResponse(anchorBody))(p)));
    render(<LogIntegrity />);
    const btn = await screen.findByText('Ancrer maintenant (coffre WORM)');
    fireEvent.click(btn);
    const notConfigured = (content: string): boolean => content.includes('coffre WORM non configuré');
    await waitFor(() => expect(screen.getByText(notConfigured)).toBeInTheDocument());
  });

  it('affiche la posture agrégée dégradée, ses constats et le lien d’export du rapport', async () => {
    const intact: ChainVerifyResult = { ok: true, checked: TOTAL_LINKS, total: TOTAL_LINKS, broken_at: null, reason: null };
    const posture: PostureReport = {
      at: '2026-12-24T18:00:00.000Z',
      verdict: 'degraded',
      chain: intact,
      head: { head_hash: HEAD.head_hash, count: HEAD.count, signed: true, key_id: HEAD.key_id, timestamped: true },
      anchoring: { last_success_at: null, age_seconds: null, fresh: false, threshold_seconds: THRESHOLD_SECONDS },
      findings: ['aucun ancrage WORM abouti'],
    };
    vi.stubGlobal(
      'fetch',
      vi.fn((p: string) => routeMock(okResponse(intact), okResponse(HEAD), undefined, undefined, okResponse(posture))(p)),
    );
    render(<LogIntegrity />);
    const isDegraded = (content: string): boolean => content.includes('Posture de conformité : DÉGRADÉE');
    await waitFor(() => expect(screen.getByText(isDegraded)).toBeInTheDocument());
    expect(screen.getByText('aucun ancrage WORM abouti')).toBeInTheDocument();
    expect(screen.getByText('Télécharger le rapport de posture (.md)')).toBeInTheDocument();
  });
});
