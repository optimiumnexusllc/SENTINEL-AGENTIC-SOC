/**
 * GOUVERNANCE DES SLA DE REMÉDIATION. Chaque vulnérabilité porte une échéance
 * `sla_due` (posée au scoring selon la bande P1..P4). Ce module, pur (aucune E/S),
 * classe une vulnérabilité par rapport à son échéance et agrège un résumé
 * décisionnel par bande — pour mesurer les dépassements, qui sont le cœur d'une
 * promesse SOC-as-a-Service.
 *
 * Seul un état « ouvert » compte pour le SLA : une fois mitigée, résolue ou
 * acceptée, l'échéance ne s'applique plus.
 */
export const SLA_DUE_SOON_SECONDS = 259200; // 72 h : fenêtre d'alerte avant échéance
const MS_PER_SECOND = 1000;

// États qui restent soumis au SLA (le travail de remédiation n'est pas terminé).
const OPEN_STATES: readonly string[] = ['open', 'in_progress'];
export const SLA_BANDS: readonly string[] = ['P1', 'P2', 'P3', 'P4'];

export type SlaStatus = 'overdue' | 'due_soon' | 'on_track' | 'closed';

export interface SlaRow {
  readonly sla_due: string | null;
  readonly state: string;
  readonly band: string | null;
  readonly accepted_until?: string | null; // échéance d'une acceptation de risque
}

/**
 * Une vulnérabilité est encore soumise au SLA si son état est ouvert, OU si c'est
 * une acceptation de risque dont l'échéance est passée (ré-entrée) : une
 * acceptation n'exempte jamais indéfiniment (CLAUDE.md §5).
 */
function subjectToSla(state: string, acceptedUntil: string | null | undefined, nowMs: number): boolean {
  if (OPEN_STATES.includes(state)) return true;
  if (state !== 'accepted' || acceptedUntil === null || acceptedUntil === undefined) return false;
  const until = Date.parse(acceptedUntil);
  return !Number.isNaN(until) && until < nowMs;
}

export interface SlaBandCount {
  readonly open: number;
  readonly overdue: number;
}

export interface SlaSummary {
  readonly at: string;
  readonly open: number;
  readonly overdue: number;
  readonly due_soon: number;
  readonly on_track: number;
  readonly by_band: Record<string, SlaBandCount>;
}

/**
 * Statut SLA d'une vulnérabilité. `closed` si son état n'est plus soumis au SLA.
 * Une échéance absente vaut `on_track` (pas d'échéance → pas de dépassement).
 */
export function slaStatus(
  slaDue: string | null,
  state: string,
  nowMs: number,
  acceptedUntil: string | null = null,
): SlaStatus {
  if (!subjectToSla(state, acceptedUntil, nowMs)) return 'closed';
  if (slaDue === null) return 'on_track';
  const due = Date.parse(slaDue);
  if (Number.isNaN(due)) return 'on_track';
  if (due < nowMs) return 'overdue';
  if (due - nowMs <= SLA_DUE_SOON_SECONDS * MS_PER_SECOND) return 'due_soon';
  return 'on_track';
}

function emptyBands(): Record<string, SlaBandCount> {
  return SLA_BANDS.reduce<Record<string, SlaBandCount>>(
    (acc, b) => ({ ...acc, [b]: { open: 0, overdue: 0 } }),
    {},
  );
}

/**
 * Agrège un résumé SLA à partir des vulnérabilités (toutes bandes, tous états).
 * Seuls les états ouverts sont comptés ; les dépassements sont ventilés par bande.
 */
export function summarizeSla(rows: readonly SlaRow[], nowMs: number): SlaSummary {
  const statuses = rows.map((r) => ({
    band: r.band,
    status: slaStatus(r.sla_due, r.state, nowMs, r.accepted_until ?? null),
  }));
  const openOnes = statuses.filter((s) => s.status !== 'closed');
  const by_band = openOnes.reduce<Record<string, SlaBandCount>>((acc, s) => {
    if (s.band === null || !SLA_BANDS.includes(s.band)) return acc;
    const prev = acc[s.band];
    const overdue = prev.overdue + (s.status === 'overdue' ? 1 : 0);
    return { ...acc, [s.band]: { open: prev.open + 1, overdue } };
  }, emptyBands());

  const count = (want: SlaStatus): number => statuses.filter((s) => s.status === want).length;
  return {
    at: new Date(nowMs).toISOString(),
    open: openOnes.length,
    overdue: count('overdue'),
    due_soon: count('due_soon'),
    on_track: count('on_track'),
    by_band,
  };
}
