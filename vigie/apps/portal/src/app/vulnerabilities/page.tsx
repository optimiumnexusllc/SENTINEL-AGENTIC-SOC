import type { ReactElement } from 'react';
import { listVulnerabilities } from '@/lib/api';
import { getAccessToken } from '@/lib/session';
import { VulnerabilitiesTable } from '@/components/VulnerabilitiesTable';

// Données par tenant : jamais mises en cache ni pré-rendues au build.
export const dynamic = 'force-dynamic';

export default async function VulnerabilitiesPage(): Promise<ReactElement> {
  const token = await getAccessToken();
  if (!token) {
    return (
      <section>
        <h1>Vulnérabilités</h1>
        <p role="status">Connexion requise pour afficher les vulnérabilités de votre organisation.</p>
      </section>
    );
  }
  const items = await listVulnerabilities(token);
  return (
    <section>
      <h1>Vulnérabilités</h1>
      <VulnerabilitiesTable items={items} />
    </section>
  );
}
