import chainsData from './correlation-chains.json';
import type { DetectionItem } from './types';

/**
 * Inventaire des chaînes de corrélation du moteur XDR, projeté depuis la source de vérité
 * unique `correlation-chains.json` (exportée de scale/sentinel_correlate.py). Panneau de
 * capacité : il montre ce que le moteur SAIT détecter, ordonné selon la kill-chain ATT&CK.
 * `buildChainCoverage` y superpose la couverture OBSERVÉE d'un tenant (nombre de détections
 * par chaîne), en comptant sur l'ENSEMBLE complet des techniques de chaque chaîne (pas la
 * seule technique représentative), les ensembles étant disjoints. Pur et déterministe.
 */

export type ChainSeverity = 'medium' | 'high' | 'critical';

export interface CorrelationChain {
  id: string;
  label: string;
  technique: string;
  techniques: readonly string[];
  ruleId: string;
  tactic: string;
  tacticLabel: string;
  severity: ChainSeverity;
}

export interface ChainCoverageRow extends CorrelationChain {
  count: number;
  count7d: number;
  count30d: number;
  active: boolean;
}

const NONE = 0;
const SUBTECH_SEP = '.';
const PARENT = 0;
const MS_PER_DAY = 86_400_000;
const DAYS_WEEK = 7;
const DAYS_MONTH = 30;
const WINDOW_7D = DAYS_WEEK * MS_PER_DAY;
const WINDOW_30D = DAYS_MONTH * MS_PER_DAY;

// Normalise la sévérité brute de l'export en une valeur du type fermé (défaut prudent : high).
function toChainSeverity(raw: string): ChainSeverity {
  if (raw === 'critical') return 'critical';
  if (raw === 'medium') return 'medium';
  return 'high';
}

const CHAINS: readonly CorrelationChain[] = chainsData.chains.map((c) => ({
  id: c.id,
  label: c.label,
  technique: c.technique,
  techniques: c.techniques,
  ruleId: c.rule_id,
  tactic: c.tactic,
  tacticLabel: c.tactic_label,
  severity: toChainSeverity(c.severity),
}));

/** Les chaînes de corrélation, déjà ordonnées selon la kill-chain (amont → aval). */
export function listCorrelationChains(): readonly CorrelationChain[] {
  return CHAINS;
}

/** Nombre total de chaînes couvertes par le moteur. */
export function chainCount(): number {
  return CHAINS.length;
}

function parentTechnique(mitre: string | null): string | null {
  if (mitre === null || mitre.length === NONE) return null;
  const parent = mitre.split(SUBTECH_SEP)[PARENT];
  return parent === undefined ? null : parent;
}

interface TechniqueCounts {
  total: number;
  last7d: number;
  last30d: number;
}

function emptyCounts(): TechniqueCounts {
  return { total: NONE, last7d: NONE, last30d: NONE };
}

// Âge d'une détection en ms, ou null si l'horodatage manque (non attribué à une fenêtre).
function ageMs(awareAt: string | null, nowMs: number): number | null {
  if (awareAt === null) return null;
  const parsed = Date.parse(awareAt);
  return Number.isNaN(parsed) ? null : nowMs - parsed;
}

/**
 * Superpose la couverture observée : pour chaque chaîne, le nombre de détections du tenant
 * dont la technique parente appartient à l'ensemble de la chaîne — total, et sur 7 et 30
 * jours (par `aware_at`). Une détection sans horodatage compte au total mais dans aucune
 * fenêtre (honnêteté). `active` dès la première détection (tout horizon). `nowMs` est
 * injectable pour le déterminisme des tests.
 */
export function buildChainCoverage(
  detections: readonly DetectionItem[],
  nowMs: number = Date.now(),
): readonly ChainCoverageRow[] {
  const counts = new Map<string, TechniqueCounts>();
  detections.forEach((d) => {
    const parent = parentTechnique(d.mitre);
    if (parent === null) return;
    const entry = counts.get(parent) ?? emptyCounts();
    entry.total += 1;
    const age = ageMs(d.aware_at, nowMs);
    if (age !== null && age >= NONE && age <= WINDOW_7D) entry.last7d += 1;
    if (age !== null && age >= NONE && age <= WINDOW_30D) entry.last30d += 1;
    counts.set(parent, entry);
  });
  return CHAINS.map((c) => {
    const agg = c.techniques.reduce<TechniqueCounts>((acc, tech) => {
      const e = counts.get(tech) ?? emptyCounts();
      return { total: acc.total + e.total, last7d: acc.last7d + e.last7d, last30d: acc.last30d + e.last30d };
    }, emptyCounts());
    return { ...c, count: agg.total, count7d: agg.last7d, count30d: agg.last30d, active: agg.total > NONE };
  });
}
