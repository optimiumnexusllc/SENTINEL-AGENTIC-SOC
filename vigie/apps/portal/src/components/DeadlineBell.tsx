'use client';

import { useEffect, useState } from 'react';
import type { ReactElement } from 'react';
import type { DeadlineSummary } from '@/lib/countdown';

const POLL_MS = 60_000; // re-sondage toutes les 60 s

type Bell = (DeadlineSummary & { unavailable: false }) | { unavailable: true } | null;

/**
 * Pastille d'alerte de navigation : montre le nombre d'échéances en retard ou
 * bientôt dues, sans ouvrir la page Conformité. Interroge la route BFF (le jeton
 * reste côté serveur). Silencieuse si rien d'urgent ou si indisponible.
 */
export function DeadlineBell(): ReactElement | null {
  const [bell, setBell] = useState<Bell>(null);

  useEffect(() => {
    let alive = true;
    const load = async (): Promise<void> => {
      try {
        const res = await fetch('/api/deadlines', { cache: 'no-store' });
        const data = (await res.json()) as Exclude<Bell, null>;
        if (alive) setBell(data);
      } catch {
        if (alive) setBell({ unavailable: true });
      }
    };
    void load();
    const timer = setInterval(() => void load(), POLL_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
  }, []);

  if (!bell || bell.unavailable) return null;
  const urgent = bell.overdue + bell.due_soon;
  if (urgent === 0) return null;

  const tone = bell.overdue > 0 ? 'bell-overdue' : 'bell-due';
  const title = `${bell.overdue} en retard, ${bell.due_soon} bientôt dû(s)`;
  return (
    <a href="/compliance" className={`deadline-bell ${tone}`} title={title} aria-label={`Échéances urgentes : ${title}`}>
      ⚠ {urgent}
    </a>
  );
}
