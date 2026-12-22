import type { ReactElement } from 'react';
import { listTenants } from '@/lib/api';
import { getAccessToken } from '@/lib/session';
import type { TenantSummary } from '@/lib/types';
import { TenantsTable } from '@/components/TenantsTable';
import { createTenantAction } from './actions';

export const dynamic = 'force-dynamic';

const ONB_MSG: Record<string, string> = {
  created: 'Tenant provisionné.',
  slug: 'Slug invalide : minuscules, chiffres et tirets, 2 à 31 caractères, initiale alphabétique.',
  name: 'Le nom du tenant est requis.',
  forbidden: 'Rôle « platform » requis pour provisionner un tenant.',
  conflict: 'Ce slug est déjà pris par un autre tenant.',
  bad_request: 'Saisie refusée par l’API (slug ou nom invalide).',
  error: 'Erreur serveur lors du provisioning.',
};

function first(value: string | string[] | undefined): string | undefined {
  return typeof value === 'string' ? value : undefined;
}

export default async function OnboardingPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<ReactElement> {
  const token = await getAccessToken();
  if (!token) {
    return (
      <section>
        <h1>Onboarding tenant</h1>
        <p role="status">Connexion requise.</p>
        <p>
          <a href="/api/auth/signin?callbackUrl=/onboarding">Se connecter</a>
        </p>
      </section>
    );
  }

  const sp = await searchParams;
  const onb = first(sp.onb);
  const onbMsg = onb ? ONB_MSG[onb] : undefined;
  const createdSlug = first(sp.slug);
  const createdClaim = first(sp.claim);

  let tenants: TenantSummary[] = [];
  let loadError = false;
  try {
    tenants = await listTenants(token);
  } catch {
    loadError = true; // typiquement 403 (rôle non-plateforme) — signalé, jamais masqué
  }

  return (
    <section>
      <h1>Onboarding tenant</h1>
      <p>Provisionner un nouveau client SOC : création du tenant et, si déclaré, initialisation de son profil réglementaire sous l’isolation du nouveau tenant.</p>

      {loadError && (
        <p role="alert" className="banner banner-warn">
          Chargement impossible : rôle « platform » requis, ou service indisponible.
        </p>
      )}

      {onbMsg && (
        <p role={onb === 'created' ? 'status' : 'alert'} className={onb === 'created' ? 'banner' : 'banner banner-warn'}>
          {onbMsg}
        </p>
      )}

      {onb === 'created' && createdSlug && createdClaim && (
        <div role="status" className="banner">
          <p>
            Tenant <strong>{createdSlug}</strong> créé. Pour finaliser l’accès, créez dans Keycloak (realm <code>vigie</code>) le
            premier administrateur avec l’attribut <code>tenant={createdClaim}</code> et le rôle <code>admin</code>.
          </p>
        </div>
      )}

      <h2>Nouveau tenant</h2>
      <form action={createTenantAction} className="stack">
        <label>
          Slug (identifiant URL, immuable)
          <input name="slug" required pattern="[a-z][a-z0-9-]{1,30}" aria-describedby="slug-aide" />
        </label>
        <p id="slug-aide" className="hint">
          Minuscules, chiffres et tirets ; 2 à 31 caractères ; commence par une lettre. Ex. <code>acme</code>, <code>my-org-2</code>.
        </p>
        <label>
          Nom affiché
          <input name="name" required />
        </label>
        <fieldset className="stack">
          <legend>Profil réglementaire initial (optionnel)</legend>
          <label>
            <input type="checkbox" name="declare_now" /> Déclarer le profil dès maintenant
          </label>
          <label>
            <input type="checkbox" name="is_manufacturer" /> Fabricant (CRA art. 14)
          </label>
          <label>
            <input type="checkbox" name="is_essential_entity" /> Entité essentielle/importante (NIS2 art. 23)
          </label>
          <label>
            <input type="checkbox" name="is_financial_entity" /> Entité financière (DORA art. 19)
          </label>
          <p className="hint">Sans déclaration ici, l’administrateur du tenant la renseignera depuis sa page Administration.</p>
        </fieldset>
        <button type="submit">Provisionner le tenant</button>
      </form>

      <h2>Tenants provisionnés</h2>
      <TenantsTable items={tenants} />
    </section>
  );
}
