import NextAuth from 'next-auth';
import Keycloak from 'next-auth/providers/keycloak';
import {
  isExpired,
  mergeAccount,
  refreshAccessToken,
  sessionWithToken,
  type AuthToken,
  type RefreshConfig,
} from '@/lib/auth-callbacks';

// Auth.js (next-auth v5) + Keycloak. Lit AUTH_KEYCLOAK_ID / _SECRET / _ISSUER et
// AUTH_SECRET. Les callbacks délèguent à la logique pure (auth-callbacks.ts).
function refreshConfig(): RefreshConfig {
  return {
    issuer: process.env.AUTH_KEYCLOAK_ISSUER ?? '',
    clientId: process.env.AUTH_KEYCLOAK_ID ?? '',
    clientSecret: process.env.AUTH_KEYCLOAK_SECRET, // undefined => client public (PKCE)
  };
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers: [
    Keycloak({
      clientId: process.env.AUTH_KEYCLOAK_ID,
      issuer: process.env.AUTH_KEYCLOAK_ISSUER,
      // Client public + PKCE : pas d'authentification au point de terminaison token.
      client: { token_endpoint_auth_method: 'none' },
    }),
  ],
  callbacks: {
    async jwt({ token, account, profile }) {
      const current = token as AuthToken;
      if (account) return { ...token, ...mergeAccount(current, account, profile) };
      if (!isExpired(current.expiresAt)) return token;
      return { ...token, ...(await refreshAccessToken(current, refreshConfig())) };
    },
    session({ session, token }) {
      return sessionWithToken(session, token as AuthToken);
    },
  },
});
