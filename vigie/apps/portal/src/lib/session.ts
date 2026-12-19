import { cookies } from 'next/headers';

// Lecture du jeton d'accès depuis la session (côté serveur). L'échange OIDC
// complet (next-auth/Keycloak) est la BRIQUE SUIVANTE ; tant qu'il n'est pas
// branché, aucun jeton n'est présent et les pages rendent un état « connexion
// requise » — jamais de donnée factice (CLAUDE.md §3).
const SESSION_TOKEN_COOKIE = 'vigie_access_token';

export async function getAccessToken(): Promise<string | null> {
  const store = await cookies();
  return store.get(SESSION_TOKEN_COOKIE)?.value ?? null;
}
