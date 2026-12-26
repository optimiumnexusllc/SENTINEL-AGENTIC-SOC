import type { ReactElement } from 'react';
import { getProfile, listAgents, getAuditTrail } from '@/lib/api';
import { getAccessToken } from '@/lib/session';
import type { Agent, TenantProfile, AuditEntry } from '@/lib/types';
import { AgentsTable } from '@/components/AgentsTable';
import { AuditTrailTable } from '@/components/AuditTrailTable';
import { enrollAction, setProfileAction } from './actions';

const AUDIT_LIMIT = 100;

export const dynamic = 'force-dynamic';

const PROFILE_MSG: Record<string, string> = {
  ok: 'Profil réglementaire enregistré.',
  forbidden: "Rôle « admin » requis pour modifier le profil.",
  bad_request: 'Saisie invalide.',
  error: 'Erreur serveur lors de l’enregistrement.',
};

const ENROLL_MSG: Record<string, string> = {
  created: 'Agent enrôlé.',
  updated: 'Agent mis à jour.',
  forbidden: "Rôle « admin » requis pour enrôler un agent.",
  conflict: 'Cet identifiant d’agent appartient déjà à un autre tenant.',
  bad_request: 'Saisie invalide : identifiant requis, ou actif inconnu pour ce tenant.',
  error: 'Erreur serveur lors de l’enrôlement.',
};

const DEFAULT_PROFILE: TenantProfile = {
  is_manufacturer: false,
  is_essential_entity: false,
  is_financial_entity: false,
  declared: false,
};

function message(table: Record<string, string>, value: string | string[] | undefined): string | undefined {
  return typeof value === 'string' ? table[value] : undefined;
}

export default async function AdminPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<ReactElement> {
  const token = await getAccessToken();
  if (!token) {
    return (
      <section>
        <h1>Administration</h1>
        <p role="status">Connexion requise.</p>
        <p>
          <a href="/api/auth/signin?callbackUrl=/admin">Se connecter</a>
        </p>
      </section>
    );
  }

  const sp = await searchParams;
  const profileMsg = message(PROFILE_MSG, sp.profile);
  const enrollMsg = message(ENROLL_MSG, sp.enroll);

  let profile: TenantProfile = DEFAULT_PROFILE;
  let agents: Agent[] = [];
  let audit: AuditEntry[] = [];
  let loadError = false;
  try {
    [profile, agents, audit] = await Promise.all([
      getProfile(token),
      listAgents(token),
      getAuditTrail(token, AUDIT_LIMIT),
    ]);
  } catch {
    loadError = true; // typiquement 403 (non-admin) — signalé, jamais masqué
  }

  return (
    <section>
      <h1>Administration</h1>
      {loadError && (
        <p role="alert" className="banner banner-warn">
          Chargement impossible : rôle « admin » requis, ou service indisponible.
        </p>
      )}

      <h2>Profil réglementaire du tenant</h2>
      {profileMsg && <p role="status">{profileMsg}</p>}
      {!profile.declared && !loadError && (
        <p role="status">Aucun profil déclaré : les régimes CRA/NIS2/DORA ne se déclencheront pas tant qu’il ne l’est pas.</p>
      )}
      <form action={setProfileAction} className="stack">
        <label>
          <input type="checkbox" name="is_manufacturer" defaultChecked={profile.is_manufacturer} /> Fabricant (CRA art. 14)
        </label>
        <label>
          <input type="checkbox" name="is_essential_entity" defaultChecked={profile.is_essential_entity} /> Entité essentielle/importante (NIS2 art. 23)
        </label>
        <label>
          <input type="checkbox" name="is_financial_entity" defaultChecked={profile.is_financial_entity} /> Entité financière (DORA art. 19)
        </label>
        <button type="submit">Enregistrer le profil</button>
      </form>

      <h2>Enrôler un agent</h2>
      {enrollMsg && <p role="status">{enrollMsg}</p>}
      <form action={enrollAction} className="stack">
        <label>
          Identifiant d’agent
          <input name="agent_id" required />
        </label>
        <label>
          Actif lié (UUID, optionnel)
          <input name="asset_id" />
        </label>
        <button type="submit">Enrôler</button>
      </form>

      <h2>Agents enrôlés</h2>
      <AgentsTable items={agents} />

      {!loadError && (
        <>
          <h2>Piste d’audit</h2>
          <p>
            Actions à effet sur votre organisation (recalcul, acceptations de risque, réponses SOAR…), 100 plus récentes.{' '}
            <a href="/api/audit-export" download>Exporter en CSV</a> — à remettre à un auditeur.
          </p>
          <AuditTrailTable items={audit} />
        </>
      )}
    </section>
  );
}
