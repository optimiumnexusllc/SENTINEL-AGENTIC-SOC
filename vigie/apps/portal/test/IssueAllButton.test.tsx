import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { IssueAllButton } from '@/components/IssueAllButton';

const HTTP_OK_MIN = 200;
const HTTP_OK_MAX = 300;
const HTTP_CREATED = 201;
const HTTP_CONFLICT = 409;
const HTTP_BAD_GATEWAY = 502;
const CANDIDATES = 3;

afterEach(() => {
  vi.restoreAllMocks();
});

function mockFetch(status: number, body: unknown): void {
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue({
      status,
      ok: status >= HTTP_OK_MIN && status < HTTP_OK_MAX,
      json: async () => body,
    }),
  );
}

describe('IssueAllButton', () => {
  it('affiche le résumé après une émission groupée réussie', async () => {
    mockFetch(HTTP_CREATED, {
      ran: true,
      leader: 'vigie-api-7c',
      generated_at: '2026-06-01T10:00:00Z',
      results: [],
      totals: { candidates: CANDIDATES, issued: CANDIDATES, archived: 0, failed: 0 },
    });
    render(<IssueAllButton />);
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('exécutée'));
    expect(screen.getByRole('status')).toHaveTextContent('vigie-api-7c');
  });

  it('signale honnêtement un conflit de leadership (409)', async () => {
    mockFetch(HTTP_CONFLICT, { error: 'déjà en cours' });
    render(<IssueAllButton />);
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('déjà en cours sur une autre réplique'));
  });

  it('signale une erreur (rôle/indispo) sans masquer', async () => {
    mockFetch(HTTP_BAD_GATEWAY, { error: 'indisponible' });
    render(<IssueAllButton />);
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('indisponible'));
  });
});
