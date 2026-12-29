import type { ReactElement } from 'react';
import type { DetectionsView } from '@/lib/types';

// Libellés d'acquittement lisibles (le sens passe par le texte, pas la couleur — WCAG).
const ACK_LABEL: Record<string, string> = {
  acknowledged: 'pris en charge',
  overdue: 'acquittement en retard',
  due_soon: 'échéance proche',
  on_track: 'dans les délais',
  closed: 'clos',
};

function ackLabel(status: string): string {
  return ACK_LABEL[status] ?? status;
}

/**
 * Détections SENTINEL : incidents d'origine corrélée (pont bus → Vigie), avec leur
 * technique ATT&CK et l'IP source. Donne à l'analyste la visibilité sur ce que la
 * corrélation automatique a remonté. Chaque ligne mène à l'incident.
 */
export function DetectionsPanel({ view }: { view: DetectionsView }): ReactElement {
  const { detections } = view;
  return (
    <section className="detections" aria-label="Détections SENTINEL">
      <h2>Détections SENTINEL</h2>
      {detections.length === 0 && <p>Aucune détection corrélée pour le moment.</p>}
      {detections.length > 0 && (
        <ul>
          {detections.map((d) => (
            <li key={d.id}>
              <a href="/incidents">
                {d.mitre ?? 'technique inconnue'} · {d.severity ?? '—'}
                {d.source_ip !== null && <> · source {d.source_ip}</>} · {ackLabel(d.ack_status)}
              </a>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
