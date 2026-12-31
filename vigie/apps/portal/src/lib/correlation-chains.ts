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

export type ChainSeverity = 'high' | 'critical';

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
  active: boolean;
}

const NONE = 0;
const SUBTECH_SEP = '.';
const PARENT = 0;

const CHAINS: readonly CorrelationChain[] = chainsData.chains.map((c) => ({
  id: c.id,
  label: c.label,
  technique: c.technique,
  techniques: c.techniques,
  ruleId: c.rule_id,
  tactic: c.tactic,
  tacticLabel: c.tactic_label,
  severity: c.severity === 'critical' ? 'critical' : 'high',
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

/**
 * Superpose la couverture observée : pour chaque chaîne, le nombre de détections du tenant
 * dont la technique parente appartient à l'ensemble de la chaîne. `active` dès la première.
 */
export function buildChainCoverage(detections: readonly DetectionItem[]): readonly ChainCoverageRow[] {
  const counts = new Map<string, number>();
  detections.forEach((d) => {
    const parent = parentTechnique(d.mitre);
    if (parent === null) return;
    counts.set(parent, (counts.get(parent) ?? NONE) + 1);
  });
  return CHAINS.map((c) => {
    const count = c.techniques.reduce((acc, tech) => acc + (counts.get(tech) ?? NONE), NONE);
    return { ...c, count, active: count > NONE };
  });
}
