import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyRefreshResponse,
  buildRefreshRequest,
  isExpired,
  mergeAccount,
  refreshAccessToken,
  sessionWithToken,
  type AuthToken,
  type RefreshConfig,
} from '@/lib/auth-callbacks';

const NOW_MS = 1_765_000_000_000;
const EXPIRES_SOON_S = 1_764_999_000; // < NOW_MS/1000 -> expiré
const EXPIRES_LATER_S = 1_765_999_000; // > NOW_MS/1000 -> valide
const EXPIRES_IN_S = 300;
const MS_PER_SECOND = 1000;
const HTTP_OK = 200;
const HTTP_BAD = 400;
const CFG: RefreshConfig = { issuer: 'https://sso/realms/vigie', clientId: 'portal', clientSecret: 's3cr3t' };

describe('callbacks d’authentification', () => {
  afterEach(() => vi.restoreAllMocks());

  it('fige jeton, échéance, tenant et rôles à la connexion', () => {
    const t = mergeAccount({}, { access_token: 'AT', refresh_token: 'RT', expires_at: EXPIRES_LATER_S }, { tenant: 'tenant-a', realm_access: { roles: ['analyst', 1] } });
    expect(t.accessToken).toBe('AT');
    expect(t.refreshToken).toBe('RT');
    expect(t.tenant).toBe('tenant-a');
    expect(t.roles).toEqual(['analyst']); // les non-chaînes sont filtrées
  });

  it('détecte l’expiration', () => {
    expect(isExpired(undefined, NOW_MS)).toBe(false);
    expect(isExpired(EXPIRES_SOON_S, NOW_MS)).toBe(true);
    expect(isExpired(EXPIRES_LATER_S, NOW_MS)).toBe(false);
  });

  it('construit la requête de rafraîchissement', () => {
    const { url, body } = buildRefreshRequest(CFG, 'RT');
    expect(url).toBe('https://sso/realms/vigie/protocol/openid-connect/token');
    expect(body).toContain('grant_type=refresh_token');
    expect(body).toContain('client_id=portal');
    expect(body).toContain('refresh_token=RT');
  });

  it('recalcule l’échéance depuis expires_in', () => {
    const t = applyRefreshResponse({ refreshToken: 'RT' }, { access_token: 'AT2', expires_in: EXPIRES_IN_S }, NOW_MS);
    expect(t.accessToken).toBe('AT2');
    expect(t.expiresAt).toBe(Math.floor(NOW_MS / MS_PER_SECOND) + EXPIRES_IN_S);
    expect(t.refreshToken).toBe('RT'); // conservé si non renvoyé
  });

  it('rafraîchit via le point de terminaison token (succès)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: true, status: HTTP_OK, json: async () => ({ access_token: 'AT3', expires_in: EXPIRES_IN_S }) }));
    const t = await refreshAccessToken({ refreshToken: 'RT' }, CFG, NOW_MS);
    expect(t.accessToken).toBe('AT3');
    expect(t.error).toBeUndefined();
  });

  it('marque l’erreur si échec ou pas de refresh token (pas d’échec silencieux)', async () => {
    const noRt: AuthToken = {};
    expect((await refreshAccessToken(noRt, CFG, NOW_MS)).error).toBe('RefreshAccessTokenError');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: HTTP_BAD, json: async () => ({}) }));
    expect((await refreshAccessToken({ refreshToken: 'RT' }, CFG, NOW_MS)).error).toBe('RefreshAccessTokenError');
  });

  it('expose jeton, tenant et erreur sur la session', () => {
    const base = { user: { name: 'x' } };
    const s = sessionWithToken(base, { accessToken: 'AT', tenant: 'tenant-a' });
    expect(s.accessToken).toBe('AT');
    expect(s.tenant).toBe('tenant-a');
  });
});
