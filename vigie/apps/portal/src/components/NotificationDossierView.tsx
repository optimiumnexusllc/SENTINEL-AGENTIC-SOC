import type { ReactElement } from 'react';
import { formatDate } from '@/lib/format';
import type { BreachNature, NotificationDossier } from '@/lib/types';
import { DeadlineBadge } from './DeadlineBadge';

// Libellé lisible de la nature de l'atteinte (le sens passe par le texte).
const NATURE_LABEL: Record<'confidentiality' | 'availability' | 'integrity', string> = {
  confidentiality: 'Confidentialité (divulgation / exfiltration)',
  availability: 'Disponibilité (destruction / chiffrement)',
  integrity: 'Intégrité (altération)',
};

function natureLabel(nature: BreachNature): string {
  return nature === null ? 'Indéterminée' : NATURE_LABEL[nature];
}

/**
 * Dossier de notification réglementaire : régimes applicables, échéances datées,
 * contenu requis. Calcul d'échéances, NON un avis juridique (disclaimer affiché).
 * Structure sémantique : une section par régime, listes ordonnées d'étapes.
 */
export function NotificationDossierView({ dossier }: { dossier: NotificationDossier }): ReactElement {
  return (
    <div>
      <dl className="meta">
        <dt>Incident</dt>
        <dd>{dossier.incident_ref}</dd>
        <dt>Connaissance</dt>
        <dd>{formatDate(dossier.aware_at)}</dd>
        <dt>Sévérité</dt>
        <dd>{dossier.severity ?? '—'}</dd>
        <dt>Régimes applicables</dt>
        <dd>{dossier.applicable_count}</dd>
        <dt>Nature de l’atteinte</dt>
        <dd>{natureLabel(dossier.breach_nature)}</dd>
      </dl>

      {dossier.breach_guidance !== null && (
        <p role="note" className="banner banner-info">
          {dossier.breach_guidance}
        </p>
      )}

      {!dossier.profile_declared && (
        <p role="alert" className="banner banner-warn">
          Profil réglementaire du tenant non déclaré : des régimes applicables peuvent manquer.
          Déclarez-le dans l’administration.
        </p>
      )}

      {dossier.regimes.length === 0 ? (
        <p role="status">Aucun régime de notification applicable en l’état.</p>
      ) : (
        dossier.regimes.map((r) => (
          <section key={r.id} aria-labelledby={`regime-${r.id}`} className="regime">
            <h2 id={`regime-${r.id}`}>{r.label}</h2>
            <p>
              Destinataires : {r.recipients} —{' '}
              <a href={r.ref} rel="noreferrer">
                texte officiel
              </a>
            </p>
            <ol>
              {r.steps.map((s) => (
                <li key={s.step}>
                  <strong>{s.description}</strong> — échéance {formatDate(s.deadline)}{' '}
                  <DeadlineBadge state={s.status.state} />
                  {s.status.note ? <span className="muted"> ({s.status.note})</span> : null}
                </li>
              ))}
            </ol>
            {r.required_content.length > 0 && (
              <details>
                <summary>Contenu requis</summary>
                <ul>
                  {r.required_content.map((c) => (
                    <li key={c}>{c}</li>
                  ))}
                </ul>
              </details>
            )}
          </section>
        ))
      )}

      <p className="muted">
        <small>{dossier.disclaimer}</small>
      </p>
    </div>
  );
}
