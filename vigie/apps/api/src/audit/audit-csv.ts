// Sérialisation CSV (RFC 4180) de la piste d'audit, en fonction PURE et
// déterministe. Échappement sans regex : un champ contenant virgule, guillemet
// ou saut de ligne est entouré de guillemets, les guillemets internes doublés.
// Le détail (JSON) est sérialisé compactement dans une seule cellule échappée.

export interface AuditCsvRow {
  readonly at: string;
  readonly actor: string;
  readonly action: string;
  readonly target: string | null;
  readonly detail: unknown;
}

const COLUMNS = ['at', 'actor', 'action', 'target', 'detail'] as const;
const ROW_SEP = '\r\n';

function escapeCsv(raw: string): string {
  const needsQuoting = raw.includes(',') || raw.includes('"') || raw.includes('\n') || raw.includes('\r');
  const doubled = raw.split('"').join('""');
  return needsQuoting ? `"${doubled}"` : doubled;
}

function detailCell(detail: unknown): string {
  if (detail === null || detail === undefined) return '';
  try {
    const s = JSON.stringify(detail);
    return s === undefined ? '' : escapeCsv(s);
  } catch {
    return '';
  }
}

function rowOf(r: AuditCsvRow): string {
  return [escapeCsv(r.at), escapeCsv(r.actor), escapeCsv(r.action), r.target === null ? '' : escapeCsv(r.target), detailCell(r.detail)].join(
    ',',
  );
}

/** CSV de la piste d'audit : en-tête + une ligne par entrée. Déterministe. */
export function auditToCsv(entries: readonly AuditCsvRow[]): string {
  const header = COLUMNS.join(',');
  const rows = entries.map(rowOf);
  return [header, ...rows].join(ROW_SEP) + ROW_SEP;
}
