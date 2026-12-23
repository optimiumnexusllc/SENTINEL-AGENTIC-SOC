// Santé d'archivage du parc, dérivée en fonction PURE de la vue plateforme déjà
// chargée (aucun appel supplémentaire). Reflète les mêmes signaux que l'endpoint
// Prometheus /metrics, pour un coup d'œil opérateur.
import type { PlatformComplianceOverview } from './types';

const FULL_PCT = 100;

export type ArchivalStatus = 'ok' | 'warn' | 'none';

export interface ArchivalHealth {
  tenants: number;
  issued: number; // tenants ayant émis >= 1 relevé
  archived: number; // dernière émission archivée
  unarchived: number; // émis mais dernière émission non archivée (signal)
  neverIssued: number;
  archivedPct: number; // archived / issued (0 si aucun émis)
  lastIssuedAt: string | null; // émission la plus récente du parc
  status: ArchivalStatus; // warn si unarchived>0 ; none si rien émis ; sinon ok
}

// Date d'émission la plus récente du parc (comparaison lexicale d'ISO-8601).
function latestIssuance(overview: PlatformComplianceOverview): string | null {
  return overview.tenants.reduce<string | null>((acc, t) => {
    if (t.last_issued_at === null) return acc;
    if (acc === null || t.last_issued_at > acc) return t.last_issued_at;
    return acc;
  }, null);
}

function statusOf(issued: number, unarchived: number): ArchivalStatus {
  if (issued === 0) return 'none';
  return unarchived > 0 ? 'warn' : 'ok';
}

export function computeArchivalHealth(overview: PlatformComplianceOverview): ArchivalHealth {
  const { tenants, issued, archived } = overview.totals;
  const unarchived = issued - archived;
  const archivedPct = issued === 0 ? 0 : Math.round((archived / issued) * FULL_PCT);
  const status = statusOf(issued, unarchived);
  return {
    tenants,
    issued,
    archived,
    unarchived,
    neverIssued: tenants - issued,
    archivedPct,
    lastIssuedAt: latestIssuance(overview),
    status,
  };
}
