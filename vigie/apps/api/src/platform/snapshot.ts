// Instantané PROBANT de la posture d'archivage du parc : sérialisation
// canonique DÉTERMINISTE (clés ordonnées, tenants triés) sur laquelle on calcule
// l'empreinte et le sceau (mêmes primitives que le relevé). Permet à un auditeur
// une preuve datée de l'état d'archivage à un instant T.

export interface SnapshotMetrics {
  tenants: number;
  issued: number;
  archived: number;
  unarchived: number;
  never_issued: number;
  issuances: number;
  last_at: string | null;
}

export interface UnarchivedTenant {
  id: string;
  slug: string;
  last_issued_at: string | null;
  last_signed: boolean | null;
  last_timestamped: boolean | null;
}

export interface ArchivalSnapshot {
  generated_at: string;
  metrics: SnapshotMetrics;
  unarchived_tenants: UnarchivedTenant[];
}

// Tri stable des tenants par identifiant (sans ternaire imbriqué).
function byId(a: UnarchivedTenant, b: UnarchivedTenant): number {
  return a.id.localeCompare(b.id);
}

/**
 * Chaîne canonique de l'instantané : ordre des clés fixe et tenants triés par id,
 * pour que l'empreinte soit reproductible indépendamment de l'ordre de la source.
 */
export function canonicalSnapshot(s: ArchivalSnapshot): string {
  const m = s.metrics;
  return JSON.stringify({
    generated_at: s.generated_at,
    metrics: {
      tenants: m.tenants,
      issued: m.issued,
      archived: m.archived,
      unarchived: m.unarchived,
      never_issued: m.never_issued,
      issuances: m.issuances,
      last_at: m.last_at,
    },
    unarchived_tenants: [...s.unarchived_tenants].sort(byId).map((t) => ({
      id: t.id,
      slug: t.slug,
      last_issued_at: t.last_issued_at,
      last_signed: t.last_signed,
      last_timestamped: t.last_timestamped,
    })),
  });
}
