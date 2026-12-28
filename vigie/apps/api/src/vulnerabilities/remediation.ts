/**
 * CYCLE DE REMÉDIATION DES VULNÉRABILITÉS (symétrique du cycle de vie des
 * incidents). Le SLA de remédiation (sla.ts) mesure le RESPECT des échéances ;
 * ce module, pur (aucune E/S), couvre la RÉALISATION : assignation d'un
 * responsable, clôture effective (fixed_at), et le MTTR de remédiation —
 * temps moyen entre la découverte (created_at) et la correction. C'est LA
 * métrique de la gestion des vulnérabilités (« mean time to remediate »).
 */
const MS_PER_SECOND = 1000;
const SECONDS_PER_MINUTE = 60;
const MS_PER_MINUTE = MS_PER_SECOND * SECONDS_PER_MINUTE;
const ROUND_TENTHS = 10;
const ASSIGNEE_MAX_LENGTH = 128;
const OPEN_STATES: readonly string[] = ['open', 'in_progress', 'mitigated'];

export interface RemediationRow {
  readonly created_at: string | null;
  readonly fixed_at: string | null;
  readonly state: string;
  readonly assigned_to: string | null;
}

export interface RemediationSummary {
  readonly at: string;
  readonly mttr_minutes: number | null;
  readonly remediated: number;
  readonly open: number;
  readonly unassigned_open: number;
  readonly assigned_open: number;
}

/** Écart en minutes entre deux horodatages ISO, ou null si invalide/incohérent. */
function minutesBetween(fromIso: string | null, toIso: string | null): number | null {
  if (fromIso === null || toIso === null) return null;
  const from = Date.parse(fromIso);
  const to = Date.parse(toIso);
  if (Number.isNaN(from) || Number.isNaN(to) || to < from) return null;
  return (to - from) / MS_PER_MINUTE;
}

/** Moyenne arrondie au dixième, ou null si l'échantillon est vide (pas de 0 trompeur). */
function meanMinutes(values: readonly number[]): number | null {
  if (values.length === 0) return null;
  const sum = values.reduce((acc, v) => acc + v, 0);
  return Math.round((sum / values.length) * ROUND_TENTHS) / ROUND_TENTHS;
}

/**
 * Agrège le cycle de remédiation du parc d'un tenant : MTTR (découverte →
 * correction), nombre de vulnérabilités remédiées, ouvertes, et ouvertes
 * assignées / non assignées. Déterministe.
 */
export function summarizeRemediation(rows: readonly RemediationRow[], nowMs: number): RemediationSummary {
  const mttrSamples = rows
    .map((r) => minutesBetween(r.created_at, r.fixed_at))
    .filter((v): v is number => v !== null);
  const openRows = rows.filter((r) => r.fixed_at === null && OPEN_STATES.includes(r.state));
  const unassigned = openRows.filter((r) => r.assigned_to === null).length;
  return {
    at: new Date(nowMs).toISOString(),
    mttr_minutes: meanMinutes(mttrSamples),
    remediated: rows.filter((r) => r.fixed_at !== null).length,
    open: openRows.length,
    unassigned_open: unassigned,
    assigned_open: openRows.length - unassigned,
  };
}

/** Valide un identifiant de responsable (non vide, borné). Lève une erreur sinon. */
export function parseAssignee(raw: unknown): string {
  if (typeof raw !== 'string') throw new Error('assignee doit être une chaîne');
  const v = raw.trim();
  if (v.length === 0) throw new Error('assignee ne peut pas être vide');
  if (v.length > ASSIGNEE_MAX_LENGTH) throw new Error('assignee trop long');
  return v;
}
