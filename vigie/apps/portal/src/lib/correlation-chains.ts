import chainsData from './correlation-chains.json';

/**
 * Inventaire des chaînes de corrélation du moteur XDR, projeté depuis la source de vérité
 * unique `correlation-chains.json` (exportée de scale/sentinel_correlate.py). Panneau de
 * capacité : il montre ce que le moteur SAIT détecter, ordonné selon la kill-chain ATT&CK.
 * Pur et déterministe ; aucune donnée inventée.
 */

export type ChainSeverity = 'high' | 'critical';

export interface CorrelationChain {
  id: string;
  label: string;
  technique: string;
  tactic: string;
  tacticLabel: string;
  severity: ChainSeverity;
}

const CHAINS: readonly CorrelationChain[] = chainsData.chains.map((c) => ({
  id: c.id,
  label: c.label,
  technique: c.technique,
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
