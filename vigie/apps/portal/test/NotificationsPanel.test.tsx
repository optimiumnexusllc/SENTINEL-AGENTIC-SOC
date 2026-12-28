import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { NotificationsPanel } from '@/components/NotificationsPanel';
import type { Notification } from '@/lib/types';

const AT = '2026-06-01T12:00:00.000Z';
const n = (over: Partial<Notification>): Notification => ({
  id: 'id1', kind: 'posture_degraded', severity: 'warning', subject: 'Posture dégradée',
  body: 'à traiter', created_at: AT, acknowledged_at: null, ...over,
});

describe('NotificationsPanel', () => {
  it('ne rend rien quand il n’y a aucune notification', () => {
    const { container } = render(<NotificationsPanel notifications={[]} />);
    expect(container.firstChild).toBeNull();
  });

  it('liste les alertes avec leur sévérité textuelle', () => {
    render(<NotificationsPanel notifications={[n({ severity: 'critical', subject: 'SLA P1' })]} />);
    expect(screen.getByText((c) => c.includes('1 alerte'))).toBeInTheDocument();
    expect(screen.getByText('[critical]')).toBeInTheDocument();
    const item = screen.getByRole('listitem');
    expect(item.textContent).toContain('SLA P1');
  });
});
