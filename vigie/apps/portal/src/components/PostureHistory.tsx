import type { ReactElement } from 'react';
import type { NetworkPostureEvent } from '@/lib/types';

const LABEL_BY_SURFACE: Record<NetworkPostureEvent['admin_surface'], string> = {
  open: 'Ouverte à tous',
  restricted: 'Restreinte',
  unknown: 'Inconnue',
};

function surfaceDetail(event: NetworkPostureEvent): string {
  if (event.admin_surface === 'restricted' && event.admin_cidr !== null) return ` (${event.admin_cidr})`;
  return '';
}

function toneClass(surface: NetworkPostureEvent['admin_surface']): string {
  if (surface === 'open') return 'posture-event is-open';
  if (surface === 'restricted') return 'posture-event is-restricted';
  return 'posture-event is-unknown';
}

function formatDate(iso: string): string {
  const parsed = new Date(iso);
  return Number.isNaN(parsed.getTime()) ? iso : parsed.toLocaleString('fr-FR');
}

/**
 * Journal d'audit des changements de posture réseau (surface d'administration) : une entrée
 * par évolution réelle, du plus récent au plus ancien. Le sens passe par le texte (libellé +
 * plage), jamais la couleur seule (WCAG). Rien n'est affiché quand l'historique est vide
 * (dégradation honnête). Traçabilité pour audit / autorité.
 */
export function PostureHistory({ events }: { events: readonly NetworkPostureEvent[] }): ReactElement | null {
  if (events.length === 0) return null;
  return (
    <section className="posture-history" aria-label="Historique de posture réseau">
      <h2>Historique de la surface d’administration</h2>
      <ol className="posture-history-list">
        {events.map((event) => (
          <li key={`${event.recorded_at}-${event.admin_surface}`} className={toneClass(event.admin_surface)}>
            <span className="posture-event-when">{formatDate(event.recorded_at)}</span>
            <span className="posture-event-what">
              {LABEL_BY_SURFACE[event.admin_surface]}
              {surfaceDetail(event)}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
