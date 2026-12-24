import type { ReactElement } from 'react';
import { getPlatformCompliance } from '@/lib/api';
import { getAccessToken } from '@/lib/session';
import type { PlatformComplianceOverview } from '@/lib/types';
import { ParcComplianceTable } from '@/components/ParcComplianceTable';
import { IssueAllButton } from '@/components/IssueAllButton';
import { ArchivalHealth } from '@/components/ArchivalHealth';
import { LogIntegrity } from '@/components/LogIntegrity';

export const dynamic = 'force-dynamic';

export default async function PlatformPage(): Promise<ReactElement> {
  const token = await getAccessToken();
  if (!token) {
    return (
      <section>
        <h1>Plateforme</h1>
        <p role="status">Connexion requise.</p>
        <p>
          <a href="/api/auth/signin?callbackUrl=/platform">Se connecter</a>
        </p>
      </section>
    );
  }

  let overview: PlatformComplianceOverview | null = null;
  let loadError = false;
  try {
    overview = await getPlatformCompliance(token);
  } catch {
    loadError = true; // typiquement 403 (rôle non-plateforme) — signalé, jamais masqué
  }

  return (
    <section>
      <h1>Conformité du parc</h1>
      <p>Posture réglementaire agrégée par tenant (vue plateforme). Les échéances dépendent du service regtimer.</p>
      <p>
        <a href="/api/platform-compliance.csv" download>
          Exporter en CSV
        </a>
      </p>

      {overview && <ArchivalHealth data={overview} />}

      {overview && <IssueAllButton />}

      {overview && <LogIntegrity />}

      {loadError && (
        <p role="alert" className="banner banner-warn">
          Chargement impossible : rôle « platform » requis, ou service indisponible.
        </p>
      )}

      {overview && <ParcComplianceTable data={overview} />}
    </section>
  );
}
