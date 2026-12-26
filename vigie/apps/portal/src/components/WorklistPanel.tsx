import type { ReactElement } from 'react';
import type { Worklist } from '@/lib/types';

const SECONDS_PER_HOUR = 3600;
const SECONDS_PER_DAY = 86400;
const HOURS_PER_DAY = 24;

/** Retard lisible : « 3 j 4 h » ou « 5 h » ou « < 1 h ». */
function humanDelay(seconds: number): string {
  const days = Math.floor(seconds / SECONDS_PER_DAY);
  const hours = Math.floor((seconds % SECONDS_PER_DAY) / SECONDS_PER_HOUR);
  if (days > 0) return `${days} j ${hours} h`;
  if (hours > 0) return `${hours} h`;
  return '< 1 h';
}

/**
 * Worklist « à traiter » : les éléments réellement en dépassement pour le tenant,
 * qui concrétisent le verdict de posture. Chaque ligne mène à sa vue détaillée.
 * Le sens passe par le texte (retard chiffré), jamais par la couleur seule (WCAG).
 */
export function WorklistPanel({ worklist }: { worklist: Worklist }): ReactElement {
  const { vulnerabilities, incidents } = worklist;
  const empty = vulnerabilities.length === 0 && incidents.length === 0;
  return (
    <section className="worklist" aria-label="À traiter">
      <h2>À traiter</h2>
      {empty && <p>Rien en dépassement — posture dans les clous.</p>}
      {vulnerabilities.length > 0 && (
        <>
          <h3>Vulnérabilités hors délai SLA ({vulnerabilities.length})</h3>
          <ul>
            {vulnerabilities.map((v) => (
              <li key={v.id}>
                <a href="/vulnerabilities">
                  {v.cve ?? v.id} · {v.band ?? '—'} · retard {humanDelay(v.overdue_seconds)}
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
      {incidents.length > 0 && (
        <>
          <h3>Incidents non acquittés dans les délais ({incidents.length})</h3>
          <ul>
            {incidents.map((i) => (
              <li key={i.id}>
                <a href="/incidents">
                  {i.ref} · {i.severity ?? '—'} · retard {humanDelay(i.overdue_seconds)}
                </a>
              </li>
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
