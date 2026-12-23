import type { ReactElement } from 'react';
import { getComplianceMatrix, getOpenDeadlines } from '@/lib/api';
import { getAccessToken } from '@/lib/session';
import type { ComplianceMatrix, OpenDeadlines } from '@/lib/types';
import { ComplianceMatrixView } from '@/components/ComplianceMatrixView';
import { LiveDeadlines } from '@/components/LiveDeadlines';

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

  // Les échéances dépendent de regtimer : un 503 est signalé sans casser la page.
  let deadlines: OpenDeadlines | null = null;
  let deadlinesError = false;
  try {
    deadlines = await getOpenDeadlines(token);
  } catch {
    deadlinesError = true;
  }

  return (
    <section>
      <h1>Conformité réglementaire</h1>
      <p>
        Régimes applicables à ce tenant, dérivés de son profil déclaré. Les échéances sont citées depuis les textes
        (EUR‑Lex). Traçabilité technique — ni certification ni avis juridique.
      </p>
      <p>
        <a href="/api/compliance-report" download>
          Télécharger le relevé (PDF)
        </a>{' '}
        ·{' '}
        <a href="/api/compliance-tsr" download>
          Jeton d’horodatage (.tsr)
        </a>{' '}
        <small>(si une TSA est configurée)</small>
      </p>

      {loadError && (
        <p role="alert" className="banner banner-warn">
          Chargement impossible : rôle « admin » ou « platform » requis, ou service indisponible.
        </p>
      )}

      {matrix && <ComplianceMatrixView matrix={matrix} />}

      <h2>Échéances en cours</h2>
      {deadlinesError ? (
        <p role="status" className="banner banner-warn">
          Échéances indisponibles : le service de calcul réglementaire (regtimer) est injoignable.
        </p>
      ) : (
        deadlines && <LiveDeadlines data={deadlines} />
      )}
    </section>
  );
}
