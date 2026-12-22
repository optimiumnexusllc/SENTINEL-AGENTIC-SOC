import type { ReactElement } from 'react';
import { notFound } from 'next/navigation';
import { auth } from '@/auth';
import { getPlaybookRun } from '@/lib/api';
import { canDecide, stateLabel } from '@/lib/soar';
import { DecisionBadge } from '@/components/DecisionBadge';
import { DecisionProvenance } from '@/components/DecisionProvenance';
import { approveAction, rejectAction } from '../actions';

export const dynamic = 'force-dynamic';

const RESPONDER = 'responder';
const ACTION_MSG: Record<string, string> = {
  ok: 'Décision enregistrée (idempotente : rejouer la même décision ne la réapplique pas).',
  forbidden: "Rôle « responder » requis pour décider.",
  conflict: 'Décision contraire impossible : action déjà décidée dans l’autre sens, ou bloquée.',
  error: 'Action introuvable ou erreur serveur.',
  bad_request: 'Requête invalide.',
};

export default async function PlaybookRunPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}): Promise<ReactElement> {
  const session = await auth();
  const token = session?.accessToken;
  if (!token) {
    return (
      <section>
        <h1>Exécution de playbook</h1>
        <p role="status">Connexion requise.</p>
        <p>
          <a href="/api/auth/signin">Se connecter</a>
        </p>
      </section>
    );
  }
  const { id } = await params;
  const detail = await getPlaybookRun(token, id);
  if (!detail) notFound();

  const sp = await searchParams;
  const actionMsg = typeof sp.action === 'string' ? ACTION_MSG[sp.action] : undefined;
  const canApprove = session.roles?.includes(RESPONDER) ?? false;

  return (
    <section>
      <h1>{detail.run.title}</h1>
      <p className="muted">
        {detail.run.finding_kind} · {detail.run.finding_ref} · {detail.run.playbook_id}
      </p>
      {actionMsg && <p role="status">{actionMsg}</p>}
      {!canApprove && (
        <p role="status" className="muted">
          Lecture seule : le rôle « responder » est requis pour approuver ou rejeter.
        </p>
      )}

      <ul className="actions">
        {detail.actions.map((a) => (
          <li key={a.id} className="action">
            <div>
              <strong>{a.description}</strong> <DecisionBadge decision={a.decision} />{' '}
              <span className="muted">
                ({a.action_kind} · {stateLabel(a.state)})
              </span>
            </div>
            {a.decision === 'blocked' && a.guard_reason && (
              <p role="status" className="muted">
                Bloqué : {a.guard_reason}
              </p>
            )}
            <DecisionProvenance action={a} />
            {canApprove && canDecide(a) && (
              <div className="row">
                <form action={approveAction}>
                  <input type="hidden" name="runId" value={detail.run.id} />
                  <input type="hidden" name="actionId" value={a.id} />
                  <button type="submit">Approuver</button>
                </form>
                <form action={rejectAction}>
                  <input type="hidden" name="runId" value={detail.run.id} />
                  <input type="hidden" name="actionId" value={a.id} />
                  <button type="submit">Rejeter</button>
                </form>
              </div>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
