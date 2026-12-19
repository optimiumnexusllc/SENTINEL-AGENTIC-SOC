import type { ReactElement } from 'react';
import { listIncidents } from '@/lib/api';
import { getAccessToken } from '@/lib/session';
import { IncidentsTable } from '@/components/IncidentsTable';

export const dynamic = 'force-dynamic';

export default async function IncidentsPage(): Promise<ReactElement> {
  const token = await getAccessToken();
  if (!token) {
    return (
      <section>
        <h1>Incidents</h1>
        <p role="status">Connexion requise pour afficher les incidents de votre organisation.</p>
        <p>
          <a href="/api/auth/signin?callbackUrl=/incidents">Se connecter</a>
        </p>
      </section>
    );
  }
  const items = await listIncidents(token);
  return (
    <section>
      <h1>Incidents</h1>
      <IncidentsTable items={items} />
    </section>
  );
}
