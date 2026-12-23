import type { ReactElement } from 'react';
import type { ComplianceMatrix, RegimeStatus } from '@/lib/types';

function RegimeRow({ regime }: { regime: RegimeStatus }): ReactElement {
  return (
    <article className={regime.applicable ? 'regime regime-on' : 'regime regime-off'}>
      <h3>
        <span className="tag">{regime.framework}</span> {regime.article} — {regime.title}
      </h3>
      <p>
        <strong>{regime.applicable ? 'Applicable' : 'Non applicable'}</strong> — {regime.basis}
      </p>
      {regime.applicable && (
        <ul>
          {regime.deadlines.map((d) => (
            <li key={d.label}>
              {d.label} : <strong>{d.within}</strong>
            </li>
          ))}
        </ul>
      )}
      <p>
        <a href={regime.url} target="_blank" rel="noreferrer">
          Texte (EUR‑Lex)
        </a>
      </p>
    </article>
  );
}

/** Matrice de conformité du tenant : régimes applicables dérivés du profil. */
export function ComplianceMatrixView({ matrix }: { matrix: ComplianceMatrix }): ReactElement {
  return (
    <div>
      {!matrix.declared && (
        <p role="status" className="banner banner-warn">
          Profil réglementaire non déclaré : aucun régime n’est présumé applicable. Déclarez le profil à l’administration.
        </p>
      )}
      {matrix.regimes.map((r) => (
        <RegimeRow key={r.id} regime={r} />
      ))}
    </div>
  );
}
