import { auth } from '@/auth';

// Jeton d'accès de la session Auth.js (côté serveur). Null si non connecté :
// les pages rendent alors un état « connexion requise » (pas de donnée factice).
export async function getAccessToken(): Promise<string | null> {
  const session = await auth();
  return session?.accessToken ?? null;
}
