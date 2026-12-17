import { createRemoteJWKSet, jwtVerify, type JWTPayload, type JWTVerifyGetKey } from 'jose';

export interface AuthContext {
  sub: string;
  tenant: string;
  roles: string[];
}

/**
 * Vérification des jetons d'accès OIDC (Keycloak) par signature RS256 et clés
 * publiques JWKS. L'émetteur (issuer) et l'audience sont contrôlés. Le tenant
 * provient d'un claim du jeton VÉRIFIÉ, jamais du corps ni d'un en-tête brut.
 */
interface OidcConfig {
  issuer: string;
  audience: string;
  tenantClaim: string;
  jwksUri: string;
}

// Lue à la vérification (pas au chargement) : l'env peut être posé après l'import.
function config(): OidcConfig {
  const issuer = process.env.OIDC_ISSUER || '';
  return {
    issuer,
    audience: process.env.OIDC_AUDIENCE || '',
    tenantClaim: process.env.OIDC_TENANT_CLAIM || 'tenant',
    jwksUri: process.env.OIDC_JWKS_URI || (issuer ? `${issuer}/protocol/openid-connect/certs` : ''),
  };
}

let resolver: JWTVerifyGetKey | undefined;

/** Point d'injection pour les tests (JWKS local). Non utilisé en production. */
export function setKeyResolver(r: JWTVerifyGetKey | undefined): void {
  resolver = r;
}

function keyResolver(jwksUri: string): JWTVerifyGetKey {
  if (!resolver) resolver = createRemoteJWKSet(new URL(jwksUri));
  return resolver;
}

function rolesOf(payload: JWTPayload): string[] {
  const realmAccess = payload['realm_access'];
  if (typeof realmAccess === 'object' && realmAccess !== null) {
    const roles = (realmAccess as { roles?: unknown }).roles;
    if (Array.isArray(roles)) return roles.map(String);
  }
  const flat = payload['roles'];
  return Array.isArray(flat) ? flat.map(String) : [];
}

export async function verifyAccessToken(token: string): Promise<AuthContext> {
  const cfg = config();
  const { payload } = await jwtVerify(token, keyResolver(cfg.jwksUri), {
    issuer: cfg.issuer || undefined,
    audience: cfg.audience || undefined,
  });
  const tenant = payload[cfg.tenantClaim];
  if (typeof tenant !== 'string' || tenant.length === 0) {
    throw new Error('claim tenant absent du jeton');
  }
  if (typeof payload.sub !== 'string' || payload.sub.length === 0) {
    throw new Error('claim sub absent du jeton');
  }
  return { sub: payload.sub, tenant, roles: rolesOf(payload) };
}
