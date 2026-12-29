/**
 * VUE « DÉTECTIONS SENTINEL » DU TENANT. Les incidents ingérés depuis le pont de
 * corrélation portent une référence `SENTINEL-<technique>-<ip>` (cf.
 * ingest/detection.adapter). Cette couche, pure (aucune E/S), repère ces incidents
 * d'origine corrélée et en extrait la technique ATT&CK et l'IP source pour un
 * affichage analyste, sans redéfinir le statut d'acquittement (réutilise `ackStatus`,
 * source unique, CLAUDE.md §1/§5).
 */
import { ackStatus, type AckStatus } from '../incidents/incident-sla';

const SENTINEL_PREFIX = 'SENTINEL-';
const REF_PARTS = 3; // SENTINEL, <technique>, <ip>
const PART_MITRE = 1;
const PART_IP = 2;
const UNKNOWN = 'na';

export interface DetectionRow {
  readonly id: string;
  readonly ref: string;
  readonly severity: string | null;
  readonly status: string;
  readonly ack_due: string | null;
  readonly acknowledged_at: string | null;
  readonly aware_at: string | null;
}

export interface DetectionItem {
  readonly id: string;
  readonly ref: string;
  readonly severity: string | null;
  readonly mitre: string | null; // technique ATT&CK extraite de la référence
  readonly source_ip: string | null;
  readonly status: string;
  readonly ack_status: AckStatus;
  readonly aware_at: string | null;
}

export interface DetectionsView {
  readonly at: string;
  readonly detections: readonly DetectionItem[];
}

/** Vrai si la référence est celle d'un incident d'origine SENTINEL (corrélé). */
export function isDetectionRef(ref: string): boolean {
  return ref.startsWith(SENTINEL_PREFIX);
}

/**
 * Extrait la technique ATT&CK et l'IP source d'une référence
 * `SENTINEL-<technique>-<ip>`. Ni la technique (ex. T1110.003) ni l'IP ne
 * contiennent de tiret, donc un découpage simple suffit — pas d'expression
 * régulière. Un marqueur `na` ou un format inattendu rend null (jamais d'invention).
 */
export function parseDetectionRef(ref: string): { mitre: string | null; sourceIp: string | null } {
  const parts = ref.split('-');
  if (parts.length < REF_PARTS) return { mitre: null, sourceIp: null };
  const mitre = parts[PART_MITRE];
  const ip = parts[PART_IP];
  return {
    mitre: mitre === UNKNOWN || mitre === '' ? null : mitre,
    sourceIp: ip === UNKNOWN || ip === '' ? null : ip,
  };
}

/** Tri décroissant par date de prise de conscience : la plus récente en tête. */
function byMostRecent(a: DetectionItem, b: DetectionItem): number {
  return (b.aware_at ?? '').localeCompare(a.aware_at ?? '');
}

/**
 * Construit la vue des détections SENTINEL : incidents d'origine corrélée, enrichis
 * de leur technique et IP source, statut d'acquittement réel, triés du plus récent.
 */
export function buildDetectionsView(rows: readonly DetectionRow[], nowMs: number): DetectionsView {
  const detections = rows
    .filter((r) => isDetectionRef(r.ref))
    .map((r) => {
      const { mitre, sourceIp } = parseDetectionRef(r.ref);
      return {
        id: r.id,
        ref: r.ref,
        severity: r.severity,
        mitre,
        source_ip: sourceIp,
        status: r.status,
        ack_status: ackStatus(r.ack_due, r.acknowledged_at, r.status, nowMs),
        aware_at: r.aware_at,
      };
    })
    .sort(byMostRecent);
  return { at: new Date(nowMs).toISOString(), detections };
}
