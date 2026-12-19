import type { ReactElement } from 'react';
import { auth, signIn, signOut } from '@/auth';

// Contrôle connexion/déconnexion (Keycloak via Auth.js). Server actions : aucun
// secret ni jeton ne part au client.
export async function AuthStatus(): Promise<ReactElement> {
  const session = await auth();
  if (!session) {
    return (
      <form
        action={async () => {
          'use server';
          await signIn('keycloak');
        }}
      >
        <button type="submit">Se connecter</button>
      </form>
    );
  }
  return (
    <form
      action={async () => {
        'use server';
        await signOut();
      }}
    >
      <span>{session.tenant ?? 'Connecté'}</span>{' '}
      <button type="submit">Se déconnecter</button>
    </form>
  );
}
