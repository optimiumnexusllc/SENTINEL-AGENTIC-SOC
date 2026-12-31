import catalog from './soar-catalog.json';
import type { CorrelationChain } from './correlation-chains';

/**
 * Relie une chaîne de détection à son playbook de réponse SOAR. La liaison se fait par
 * intersection des JETONS de la chaîne (son rule_id + ses techniques) avec les `respondsTo`
 * déclarés des playbooks. Le catalogue provient de soar-catalog.json, miroir versionné du
 * moteur SOAR (comparé au moteur par un test côté API) : aucune dérive entre la vue analyste
 * et le code de réponse. Pur et déterministe.
 */

export interface PlaybookRef {
  id: string;
  title: string;
}

interface CatalogEntry {
  id: string;
  title: string;
  respondsTo: string[];
}

const PLAYBOOKS: readonly CatalogEntry[] = catalog.playbooks;

/** Le playbook de réponse d'une chaîne, ou null si aucune réponse dédiée n'existe. */
export function responseForChain(chain: CorrelationChain): PlaybookRef | null {
  const tokens = new Set<string>([chain.ruleId, ...chain.techniques]);
  const match = PLAYBOOKS.find((pb) => pb.respondsTo.some((token) => tokens.has(token)));
  return match === undefined ? null : { id: match.id, title: match.title };
}
