import type { ReactElement } from 'react';
import { auth } from '@/auth';
import { listVulnerabilities, getSlaSummary, getAcceptedRegister, getVulnRemediationMetrics } from '@/lib/api';
import type { SlaSummary, AcceptedEntry, VulnRemediationSummary } from '@/lib/types';
import { VulnerabilitiesTable } from '@/components/VulnerabilitiesTable';
import { AcceptedRegisterTable } from '@/components/AcceptedRegisterTable';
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
const ACCEPT_MSG: Record<string, string> = {
  ok: 'Risque accepté : la vulnérabilité sort du SLA jusqu’à l’échéance, puis y ré-entre.',
  forbidden: "Rôle « responder » requis pour accepter un risque.",
  bad_request: 'Acceptation refusée : justification (≥ 8 car.) et échéance future (≤ 365 j) requises.',
  not_found: 'Vulnérabilité introuvable.',
  error: 'Erreur lors de l’acceptation.',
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
  const acceptMsg = typeof sp.accept === 'string' ? ACCEPT_MSG[sp.accept] : undefined;
  const staleCount = typeof sp.stale === 'string' ? Number.parseInt(sp.stale, 10) : 0;
  const staleWarning =
    sp.recompute === 'ok' && Number.isFinite(staleCount) && staleCount > 0
      ? `${staleCount} priorité(s) reposent sur un renseignement CTI périmé (> 7 j) — à rafraîchir.`
      : undefined;
  const canRecompute = session.roles?.includes(RESPONDER) ?? false;
  // Le résumé SLA est indicatif : s'il échoue, la page reste utilisable.
  const safeSla = async (): Promise<SlaSummary | null> => {
    try {
      return await getSlaSummary(token);
    } catch {
      return null;
    }
  };
  // Registre des acceptations : indicatif, ne doit pas casser la page s'il échoue.
  const safeAccepted = async (): Promise<AcceptedEntry[] | null> => {
    try {
      return await getAcceptedRegister(token);
    } catch {
      return null;
    }
  };
  // Métriques de remédiation (MTTR) : indicatives, ne cassent pas la page.
  const safeRemediation = async (): Promise<VulnRemediationSummary | null> => {
    try {
      return await getVulnRemediationMetrics(token);
    } catch {
      return null;
    }
  };
  const [items, sla, accepted, remediation] = await Promise.all([
    listVulnerabilities(token),
    safeSla(),
    safeAccepted(),
    safeRemediation(),
  ]);
  const fmtMin = (m: number | null): string => (m === null ? '—' : `${m} min`);
  const slaWarning =
    sla !== null && sla.overdue > 0
      ? `${sla.overdue} vulnérabilité(s) en dépassement de SLA (dont ${sla.by_band.P1?.overdue ?? 0} en P1).`
      : undefined;
  return (
    <section>
      <h1>Vulnérabilités</h1>
      {msg && <p role="status">{msg}</p>}
      {acceptMsg && (
        <p role="status" className={sp.accept === 'ok' ? 'banner banner-ok' : 'banner banner-warn'}>
          {acceptMsg}
        </p>
      )}
      {remediation !== null && (
        <p role="status" className={remediation.unassigned_open > 0 ? 'banner banner-warn' : 'banner banner-ok'}>
          Remédiation : MTTR {fmtMin(remediation.mttr_minutes)} · {remediation.remediated} corrigée(s) ·{' '}
          {remediation.open} ouverte(s) · {remediation.unassigned_open} sans responsable
        </p>
      )}
      {staleWarning && (
        <p role="status" className="banner banner-warn">
          {staleWarning}
        </p>
      )}
      {sla !== null && (
        <p role="status" className={slaWarning ? 'banner banner-warn' : 'banner banner-ok'}>
          SLA : {sla.open} ouverte(s) · {sla.overdue} en dépassement
          {' '}(dont {sla.by_band.P1?.overdue ?? 0} en P1) · {sla.due_soon} échéance &lt; 72 h
        </p>
      )}
      {canRecompute && (
        <form action={recomputeAction} className="stack">
          <button type="submit">Recalculer les priorités (CTI courant)</button>
        </form>
      )}
      <VulnerabilitiesTable items={items} canAccept={canRecompute} />
      {accepted !== null && accepted.length > 0 && (
        <section aria-labelledby="accepted-title" className="stack">
          <h2 id="accepted-title">Acceptations de risque</h2>
          <AcceptedRegisterTable items={accepted} />
        </section>
      )}
    </section>
  );
}
