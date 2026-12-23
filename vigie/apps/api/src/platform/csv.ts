// Sérialisation CSV (RFC 4180) de la posture du parc, en fonction PURE.
// Échappement sans regex : un champ contenant virgule, guillemet ou saut de
// ligne est entouré de guillemets, les guillemets internes étant doublés.

import type { PlatformComplianceOverview, TenantComplianceRow } from './platform.service';

const COLUMNS = [
  'id',
  'slug',
  'name',
  'declared',
  'applicable_regimes',
  'overdue',
  'due_soon',
  'deadlines_available',
  'last_issued_at',
  'last_signed',
  'last_timestamped',
  'last_archived',
] as const;

const ROW_SEP = '\r\n';

function escapeCsv(raw: string): string {
  const needsQuoting = raw.includes(',') || raw.includes('"') || raw.includes('\n') || raw.includes('\r');
  const doubled = raw.split('"').join('""');
  return needsQuoting ? `"${doubled}"` : doubled;
}

function cell(value: string | number | boolean | null): string {
  if (value === null) return ''; // échéance non calculable -> champ vide
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  return escapeCsv(String(value));
}

function rowOf(r: TenantComplianceRow): string {
  return [
    r.id,
    r.slug,
    r.name,
    r.declared,
    r.applicable_regimes,
    r.overdue,
    r.due_soon,
    r.deadlines_available,
    r.last_issued_at,
    r.last_signed,
    r.last_timestamped,
    r.last_archived,
  ]
    .map(cell)
    .join(',');
}

/** CSV de la posture du parc : en-tête + une ligne par tenant. Déterministe. */
export function overviewToCsv(overview: PlatformComplianceOverview): string {
  const header = COLUMNS.join(',');
  const rows = overview.tenants.map(rowOf);
  return [header, ...rows].join(ROW_SEP) + ROW_SEP;
}
