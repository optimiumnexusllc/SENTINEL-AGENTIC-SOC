import type { ReactElement } from 'react';
import { getBillingPlan, getUsage } from '@/lib/api';
import { getAccessToken } from '@/lib/session';
import { currentPeriod, isValidPeriod, recentPeriods } from '@/lib/billing-period';
import { formatCents, formatDate } from '@/lib/format';
import type { BillingPlan, UsageStatement } from '@/lib/types';
import { UsageStatementView } from '@/components/UsageStatementView';

export const dynamic = 'force-dynamic';

function first(value: string | string[] | undefined): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

function PlanSummary({ plan }: { plan: BillingPlan }): ReactElement {
  return (
    <table className="data-table">
      <caption>Grille tarifaire en vigueur</caption>
      <tbody>
        <tr>
          <th scope="row">Abonnement de base</th>
          <td>{formatCents(plan.base_cents, plan.currency)}</td>
        </tr>
        <tr>
          <th scope="row">Par incident</th>
          <td>{formatCents(plan.incident_rate_cents, plan.currency)}</td>
        </tr>
        <tr>
          <th scope="row">Par agent</th>
          <td>{formatCents(plan.agent_rate_cents, plan.currency)}</td>
        </tr>
        <tr>
          <th scope="row">Par vulnérabilité</th>
          <td>{formatCents(plan.vuln_rate_cents, plan.currency)}</td>
        </tr>
      </tbody>
    </table>
  );
}

export default async function BillingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<ReactElement> {
  const token = await getAccessToken();
  if (!token) {
    return (
      <section>
        <h1>Facturation</h1>
        <p role="status">Connexion requise.</p>
        <p>
          <a href="/api/auth/signin?callbackUrl=/billing">Se connecter</a>
        </p>
      </section>
    );
  }

  const sp = await searchParams;
  const raw = first(sp.period);
  const chosen = raw && isValidPeriod(raw) ? raw : currentPeriod();
  const periods = recentPeriods();

  let statement: UsageStatement | null = null;
  let plan: BillingPlan | null = null;
  let loadError = false;
  try {
    [statement, plan] = await Promise.all([getUsage(token, chosen), getBillingPlan(token)]);
  } catch {
    loadError = true; // typiquement 403 (rôle ni admin ni plateforme) — signalé, jamais masqué
  }

  return (
    <section>
      <h1>Facturation à l’usage</h1>

      <form method="get" action="/billing" className="stack">
        <label>
          Période de facturation
          <select name="period" defaultValue={chosen}>
            {periods.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </select>
        </label>
        <button type="submit">Afficher le relevé</button>
      </form>

      {loadError && (
        <p role="alert" className="banner banner-warn">
          Chargement impossible : rôle « admin » ou « platform » requis, ou service indisponible.
        </p>
      )}

      {statement && <UsageStatementView statement={statement} />}

      {plan ? (
        <>
          <h2>Grille tarifaire</h2>
          <p>Dernière mise à jour : {formatDate(plan.updated_at)}.</p>
          <PlanSummary plan={plan} />
        </>
      ) : (
        !loadError && (
          <p role="status">
            Aucune grille tarifaire posée pour ce tenant. La plateforme la renseigne via l’API de provisioning.
          </p>
        )
      )}
    </section>
  );
}
