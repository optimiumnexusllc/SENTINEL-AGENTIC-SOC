import type { ReactElement } from 'react';
import { notFound } from 'next/navigation';
import { getNotification } from '@/lib/api';
import { getAccessToken } from '@/lib/session';
import { NotificationDossierView } from '@/components/NotificationDossierView';

export const dynamic = 'force-dynamic';

export default async function NotificationPage({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<ReactElement> {
  const token = await getAccessToken();
  if (!token) {
    return (
      <section>
        <h1>Dossier de notification</h1>
        <p role="status">Connexion requise.</p>
        <p>
          <a href="/api/auth/signin">Se connecter</a>
        </p>
      </section>
    );
  }
  const { id } = await params;
  const dossier = await getNotification(token, id);
  if (!dossier) notFound(); // incident absent ou hors tenant -> 404
  return (
    <section>
      <h1>Dossier de notification réglementaire</h1>
      <NotificationDossierView dossier={dossier} />
    </section>
  );
}
