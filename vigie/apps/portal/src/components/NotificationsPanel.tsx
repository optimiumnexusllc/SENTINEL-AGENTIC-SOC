import type { ReactElement } from 'react';
import type { Notification } from '@/lib/types';

const HIGH_SEVERITIES: readonly string[] = ['high', 'critical'];

/**
 * Panneau des notifications ouvertes du tenant (outbox). N'apparaît que s'il y a
 * des alertes non acquittées. Le sens passe par le libellé et le texte, jamais par
 * la couleur seule (WCAG). La gravité est annoncée textuellement.
 */
export function NotificationsPanel({ notifications }: { notifications: Notification[] }): ReactElement | null {
  if (notifications.length === 0) return null;
  const urgent = notifications.some((n) => HIGH_SEVERITIES.includes(n.severity));
  return (
    <section className="notifications" aria-label="Alertes">
      <div className={urgent ? 'banner banner-warn' : 'banner banner-ok'} role="status">
        <strong>{notifications.length} alerte(s) à traiter</strong>
      </div>
      <ul>
        {notifications.map((n) => (
          <li key={n.id}>
            <strong>[{n.severity}]</strong> {n.subject}
            {n.body ? ` — ${n.body}` : ''}
          </li>
        ))}
      </ul>
    </section>
  );
}
