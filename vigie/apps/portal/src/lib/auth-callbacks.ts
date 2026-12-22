// Logique d'authentification OIDC en fonctions PURES (testables sans IdP ni
// réseau réel). auth.ts ne fait que les câbler dans next-auth/Keycloak.
// Le portail ne vérifie pas le jeton (c'est le rôle de l'API) : il le transporte
// et expose le tenant/les rôles pour l'affichage.

const MS_PER_SECOND = 1000;

export interface AuthToken {
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: number; // epoch en secondes
  tenant?: string;
  roles?: string[];
  error?: string;
}

interface AccountLike {
  access_token?: string;
  refresh_token?: string;
  expires_at?: number;
}

interface ProfileLike {
  tenant?: unknown;
  realm_access?: { roles?: unknown };
}

export interface RefreshConfig {
  issuer: string;
  clientId: string;
  clientSecret?: string; // absent pour un client public (PKCE)
}

interface TokenResponse {
  access_token: string;
  expires_in: number;
  refresh_token?: string;
}

function readRoles(profile?: ProfileLike): string[] | undefined {
  const roles = profile?.realm_access?.roles;
  if (Array.isArray(roles)) return roles.filter((r): r is string => typeof r === 'string');
  return undefined;
}

/** À la connexion : fige jeton d'accès, jeton de rafraîchissement, échéance et claims. */
export function mergeAccount(token: AuthToken, account: AccountLike, profile?: unknown): AuthToken {
  const p = (profile ?? undefined) as ProfileLike | undefined;
  const tenant = typeof p?.tenant === 'string' ? p.tenant : token.tenant;
  return {
    ...token,
    accessToken: account.access_token,
    refreshToken: account.refresh_token,
    expiresAt: account.expires_at,
    tenant,
    roles: readRoles(p) ?? token.roles,
    error: undefined,
  };
}

export function isExpired(expiresAt?: number, nowMs: number = Date.now()): boolean {
  if (expiresAt === undefined) return false;
  return nowMs >= expiresAt * MS_PER_SECOND;
}

export function buildRefreshRequest(cfg: RefreshConfig, refreshToken: string): { url: string; body: string } {
  const body = new URLSearchParams({
    grant_type: 'refresh_token',
    client_id: cfg.clientId,
    refresh_token: refreshToken,
  });
  // Client confidentiel seulement : un client public (PKCE) n'envoie pas de secret.
  if (cfg.clientSecret) body.set('client_secret', cfg.clientSecret);
  return { url: `${cfg.issuer}/protocol/openid-connect/token`, body: body.toString() };
}

export function applyRefreshResponse(token: AuthToken, data: TokenResponse, nowMs: number = Date.now()): AuthToken {
  return {
    ...token,
    accessToken: data.access_token,
    expiresAt: Math.floor(nowMs / MS_PER_SECOND) + data.expires_in,
    refreshToken: data.refresh_token ?? token.refreshToken,
    error: undefined,
  };
}

/** Rafraîchit le jeton ; en cas d'échec, marque l'erreur (jamais d'échec silencieux). */
export async function refreshAccessToken(
  token: AuthToken,
  cfg: RefreshConfig,
  nowMs: number = Date.now(),
): Promise<AuthToken> {
  if (!token.refreshToken) return { ...token, error: 'RefreshAccessTokenError' };
  const { url, body } = buildRefreshRequest(cfg, token.refreshToken);
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body,
  });
  if (!res.ok) return { ...token, error: 'RefreshAccessTokenError' };
  return applyRefreshResponse(token, (await res.json()) as TokenResponse, nowMs);
}

export interface SessionLike {
  accessToken?: string;
  tenant?: string;
  roles?: string[];
  error?: string;
}

export function sessionWithToken<T extends object>(session: T, token: AuthToken): T & SessionLike {
  return { ...session, accessToken: token.accessToken, tenant: token.tenant, roles: token.roles, error: token.error };
}
