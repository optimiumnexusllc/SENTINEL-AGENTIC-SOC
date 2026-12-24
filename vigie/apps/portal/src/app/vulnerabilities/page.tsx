import type { ReactElement } from 'react';
import { auth } from '@/auth';
import { listVulnerabilities } from '@/lib/api';
import { VulnerabilitiesTable } from '@/components/VulnerabilitiesTable';
import { recomputeAction } from './actions';

export const dynamic = 'force-dynamic';

const RESPONDER = 'responder';
const RECOMPUTE_MSG: Record<string, string> = {
  ok: 'Priorités recalculées avec le renseignement courant.',
  forbidden: "Rôle « responder » requis pour recalculer.",
  conflict: 'Recalcul impossible.',
  error: 'Erreur lors du recalcul.',
  bad_request: 'Requête invalide.',
};

export default async function VulnerabilitiesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<ReactElement> {
  const session = await auth();
  const token = session?.accessToken;
  if (!token) {
    return (
      <section>
        <h1>Vulnérabilités</h1>
        <p role="status">Connexion requise pour afficher les vulnérabilités de votre organisation.</p>
        <p>
          <a href="/api/auth/signin?callbackUrl=/vulnerabilities">Se connecter</a>
        </p>
      </section>
    );
  }
  const sp = await searchParams;
  const msg = typeof sp.recompute === 'string' ? RECOMPUTE_MSG[sp.recompute] : undefined;
  const staleCount = typeof sp.stale === 'string' ? Number.parseInt(sp.stale, 10) : 0;
  const staleWarning =
    sp.recompute === 'ok' && Number.isFinite(staleCount) && staleCount > 0
      ? `${staleCount} priorité(s) reposent sur un renseignement CTI périmé (> 7 j) — à rafraîchir.`
      : undefined;
  const canRecompute = session.roles?.includes(RESPONDER) ?? false;
  const items = await listVulnerabilities(token);
  return (
    <section>
      <h1>Vulnérabilités</h1>
      {msg && <p role="status">{msg}</p>}
      {staleWarning && (
        <p role="status" className="banner banner-warn">
          {staleWarning}
        </p>
      )}
      {canRecompute && (
        <form action={recomputeAction} className="stack">
          <button type="submit">Recalculer les priorités (CTI courant)</button>
        </form>
      )}
      <VulnerabilitiesTable items={items} />
    </section>
  );
}
