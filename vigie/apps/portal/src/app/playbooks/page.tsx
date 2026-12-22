import type { ReactElement } from 'react';
import { listPlaybookRuns } from '@/lib/api';
import { getAccessToken } from '@/lib/session';
import { PlaybookRunsTable } from '@/components/PlaybookRunsTable';

export const dynamic = 'force-dynamic';

export default async function PlaybooksPage(): Promise<ReactElement> {
  const token = await getAccessToken();
  if (!token) {
    return (
      <section>
        <h1>Réponse (SOAR)</h1>
        <p role="status">Connexion requise.</p>
        <p>
          <a href="/api/auth/signin?callbackUrl=/playbooks">Se connecter</a>
        </p>
      </section>
    );
  }
  const runs = await listPlaybookRuns(token);
  return (
    <section>
      <h1>Réponse (SOAR)</h1>
      <PlaybookRunsTable items={runs} />
    </section>
  );
}
