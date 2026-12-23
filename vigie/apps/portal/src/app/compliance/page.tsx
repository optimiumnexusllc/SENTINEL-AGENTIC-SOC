import type { ReactElement } from 'react';
import { getComplianceMatrix } from '@/lib/api';
import { getAccessToken } from '@/lib/session';
import type { ComplianceMatrix } from '@/lib/types';
import { ComplianceMatrixView } from '@/components/ComplianceMatrixView';

export const dynamic = 'force-dynamic';

export default async function CompliancePage(): Promise<ReactElement> {
  const token = await getAccessToken();
  if (!token) {
    return (
      <section>
        <h1>Conformité</h1>
        <p role="status">Connexion requise.</p>
        <p>
          <a href="/api/auth/signin?callbackUrl=/compliance">Se connecter</a>
        </p>
      </section>
    );
  }

  let matrix: ComplianceMatrix | null = null;
  let loadError = false;
  try {
    matrix = await getComplianceMatrix(token);
  } catch {
    loadError = true; // typiquement 403 (rôle insuffisant) — signalé, jamais masqué
  }

  return (
    <section>
      <h1>Conformité réglementaire</h1>
      <p>
        Régimes applicables à ce tenant, dérivés de son profil déclaré. Les échéances sont citées depuis les textes
        (EUR‑Lex). Traçabilité technique — ni certification ni avis juridique.
      </p>

      {loadError && (
        <p role="alert" className="banner banner-warn">
          Chargement impossible : rôle « admin » ou « platform » requis, ou service indisponible.
        </p>
      )}

      {matrix && <ComplianceMatrixView matrix={matrix} />}
    </section>
  );
}
