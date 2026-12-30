import type { ReactElement } from 'react';
import { auth } from '@/auth';
import { listIncidents, getIncidentSlaSummary, getIncidentMetrics, getOpenDeadlines } from '@/lib/api';
import type { IncidentSlaSummary, IncidentLifecycleSummary, PendingDeadline } from '@/lib/types';
import { soonestDeadlineByRef, regulatorySummary } from '@/lib/reg-deadline';
import { IncidentsExplorer } from '@/components/IncidentsExplorer';

export const dynamic = 'force-dynamic';

const RESPONDER = 'responder';

const ACK_MSG: Record<string, string> = {
  ok: 'Incident acquitté : pris en charge, horodatage et acteur tracés.',
  forbidden: 'Rôle « responder » requis pour acquitter.',
  not_found: 'Incident introuvable.',
  error: 'Erreur lors de l’acquittement.',
};

export default async function IncidentsPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<ReactElement> {
  const session = await auth();
  const token = session?.accessToken;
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
  const sp = await searchParams;
  const ackMsg = typeof sp.ack === 'string' ? ACK_MSG[sp.ack] : undefined;
  const canAck = session.roles?.includes(RESPONDER) ?? false;

  // Résumé SLA indicatif : s'il échoue, la page reste utilisable.
  const safeSla = async (): Promise<IncidentSlaSummary | null> => {
    try {
      return await getIncidentSlaSummary(token);
    } catch {
      return null;
    }
  };
  const safeMetrics = async (): Promise<IncidentLifecycleSummary | null> => {
    try {
      return await getIncidentMetrics(token);
    } catch {
      return null;
    }
  };
  // Échéances réglementaires en cours (RGPD art. 33, etc.) : indicatif, non bloquant.
  const safePending = async (): Promise<readonly PendingDeadline[]> => {
    try {
      return (await getOpenDeadlines(token)).pending;
    } catch {
      return [];
    }
  };
  const [items, sla, metrics, pending] = await Promise.all([
    listIncidents(token),
    safeSla(),
    safeMetrics(),
    safePending(),
  ]);
  const deadlines = soonestDeadlineByRef(pending);
  const regSummary = regulatorySummary(pending);
  const slaWarning = sla !== null && sla.overdue > 0;
  const fmt = (m: number | null): string => (m === null ? '—' : `${m} min`);

  // Alerte réglementaire en tête de liste : une notification DÉPASSÉE est une alerte
  // (role=alert) ; une échéance seulement proche est un simple avis (role=status).
  const regDueSoonSuffix = regSummary.dueSoon > 0 ? ` · ${regSummary.dueSoon} à échéance proche` : '';
  let regBanner: { tone: string; role: 'alert' | 'status'; text: string } | null = null;
  if (regSummary.overdue > 0) {
    regBanner = {
      tone: 'banner-warn',
      role: 'alert',
      text: `Notification réglementaire : ${regSummary.overdue} en retard${regDueSoonSuffix}`,
    };
  } else if (regSummary.dueSoon > 0) {
    regBanner = {
      tone: 'banner-ok',
      role: 'status',
      text: `Notification réglementaire : ${regSummary.dueSoon} à échéance proche`,
    };
  }

  return (
    <section>
      <h1>Incidents</h1>
      {ackMsg && (
        <p role="status" className={sp.ack === 'ok' ? 'banner banner-ok' : 'banner banner-warn'}>
          {ackMsg}
        </p>
      )}
      {regBanner !== null && (
        <p role={regBanner.role} className={`banner ${regBanner.tone}`}>
          {regBanner.text}
        </p>
      )}
      {sla !== null && (
        <p role="status" className={slaWarning ? 'banner banner-warn' : 'banner banner-ok'}>
          SLA de prise en charge : {sla.open} en attente · {sla.overdue} en dépassement · {sla.acknowledged} acquitté(s)
        </p>
      )}
      {metrics !== null && (
        <p role="status" className={metrics.resolution_overdue > 0 ? 'banner banner-warn' : 'banner banner-ok'}>
          Cycle de vie : MTTA {fmt(metrics.mtta_minutes)} · MTTR {fmt(metrics.mttr_minutes)} ·{' '}
          {metrics.resolved} résolu(s) · {metrics.resolution_overdue} résolution(s) en dépassement ·{' '}
          {metrics.unassigned_open} non assigné(s)
        </p>
      )}
      <IncidentsExplorer items={items} canAck={canAck} deadlines={deadlines} />
    </section>
  );
}
