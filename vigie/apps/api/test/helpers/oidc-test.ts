import { createLocalJWKSet, exportJWK, generateKeyPair, SignJWT } from 'jose';
import { setKeyResolver } from '../../src/auth/oidc';

export const ISSUER = 'https://id.test/realms/vigie';
export const AUDIENCE = 'vigie-api';

// Epoch fixe dans le passé (2001-09-09) pour fabriquer un jeton expiré.
const PAST_EPOCH = 1_000_000_000;

export interface Claims {
  sub: string;
  tenant: string;
  roles?: string[];
}

export interface SignOverrides {
  issuer?: string;
  audience?: string;
  expired?: boolean;
  wrongKey?: boolean;
}

export interface OidcHarness {
  sign(claims: Claims, overrides?: SignOverrides): Promise<string>;
}

/**
 * Installe un JWKS LOCAL (paire RSA de test) à la place du JWKS distant de
 * Keycloak, et renvoie un signeur de jetons RS256 — prouve le chemin
 * RS256/JWKS sans Keycloak vivant. La clé « wrongKey » n'est pas dans le JWKS
 * (sert aux tests de rejet).
 */
export async function setupOidc(): Promise<OidcHarness> {
  process.env.OIDC_ISSUER = ISSUER;
  process.env.OIDC_AUDIENCE = AUDIENCE;

  const good = await generateKeyPair('RS256');
  const wrong = await generateKeyPair('RS256');
  const jwk = await exportJWK(good.publicKey);
  jwk.kid = 'test';
  jwk.alg = 'RS256';
  setKeyResolver(createLocalJWKSet({ keys: [jwk] }));

  const sign = (claims: Claims, o: SignOverrides = {}): Promise<string> => {
    const key = o.wrongKey ? wrong.privateKey : good.privateKey;
    const builder = new SignJWT({ tenant: claims.tenant, roles: claims.roles ?? [] })
      .setProtectedHeader({ alg: 'RS256', kid: 'test' })
      .setSubject(claims.sub)
      .setIssuer(o.issuer ?? ISSUER)
      .setAudience(o.audience ?? AUDIENCE)
      .setIssuedAt();
    builder.setExpirationTime(o.expired ? PAST_EPOCH : '5m');
    return builder.sign(key);
  };

  return { sign };
}
