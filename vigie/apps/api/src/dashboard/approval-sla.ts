/**
 * SLA de la file d'approbation 4-eyes -- resume DETERMINISTE pour la synthese
 * direction. Une action a effet classee needs_approval par la garde attend une
 * decision humaine ; plus elle attend, plus la reponse reelle est retardee. Ce
 * module mesure l'attente (combien, la plus ancienne, combien au-dela du seuil).
 * Pur et sans I/O -> meme entree, meme texte ; testable sans base.
 */

const MS_PER_HOUR = 3_600_000;
const DEFAULT_THRESHOLD_HOURS = 24;
const NONE = 0;

export interface ApprovalForSla {
  readonly risk: string;
  readonly createdAt: Date;
}

export interface ApprovalSla {
  readonly pending: number;
  readonly oldestAgeHours: number | null;
  readonly breaching: number;
  readonly thresholdHours: number;
}

function ageHours(createdAt: Date, nowMs: number): number {
  return (nowMs - createdAt.getTime()) / MS_PER_HOUR;
}

/** Age en heures entieres (plancher) pour l'affichage par action. Meme horloge serveur. */
export function floorAgeHours(createdAt: Date, nowMs: number): number {
  return Math.floor(ageHours(createdAt, nowMs));
}

export { DEFAULT_THRESHOLD_HOURS };

/**
 * Resume l'attente de la file : nombre en attente, age de la plus ancienne
 * (heures entieres, null si file vide) et nombre au-dela du seuil d'approbation.
 */
export function summarizeApprovalSla(
  items: readonly ApprovalForSla[],
  nowMs: number,
  thresholdHours: number = DEFAULT_THRESHOLD_HOURS,
): ApprovalSla {
  const ages = items.map((i) => ageHours(i.createdAt, nowMs));
  const oldestAgeHours = ages.length > NONE ? Math.floor(Math.max(...ages)) : null;
  const breaching = ages.filter((a) => a >= thresholdHours).length;
  return { pending: items.length, oldestAgeHours, breaching, thresholdHours };
}
