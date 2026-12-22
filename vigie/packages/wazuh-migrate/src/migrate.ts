import type { MigrationAgent, MigrationPlan, WazuhAgent } from './types.ts';

const DEFAULT_CRITICALITY = 'moyenne';
const DEFAULT_EXPOSURE = 'interne-etendu';
const STATUS_NEVER = 'never_connected';

export interface PlanOptions {
  tenant: string;
  ingestUrl: string; // ex. https://vigie.example/v1/ingest/wazuh
}

function hostnameOf(a: WazuhAgent): string | null {
  return a.name || a.ip || null;
}

// Gabarit de configuration à ajouter au gestionnaire Wazuh pour faire suivre
// ses alertes vers l'ingestion Vigie. À RELIRE par l'ops (l'intégration
// s'appuie sur le script compagnon qui POSTe chaque alerte en JSON).
function managerConfigSnippet(ingestUrl: string): string {
  return [
    '<!-- ossec.conf : transfert des alertes vers Vigie (à relire) -->',
    '<integration>',
    '  <name>custom-vigie</name>',
    `  <hook_url>${ingestUrl}</hook_url>`,
    '  <alert_format>json</alert_format>',
    '</integration>',
  ].join('\n');
}

/**
 * Planifie la migration (adoption) d'un parc Wazuh vers un tenant Vigie. PUR :
 * transforme l'inventaire en entrées d'import et produit le gabarit de
 * transfert d'alertes. Les agents jamais connectés sont écartés (pas de cible
 * réelle), mais listés pour revue.
 */
export function planMigration(agents: WazuhAgent[], opts: PlanOptions): MigrationPlan {
  const skipped = agents
    .filter((a) => a.status === STATUS_NEVER)
    .map((a) => ({ agent_id: a.id, reason: 'jamais connecté' }));
  const migrationAgents: MigrationAgent[] = agents
    .filter((a) => a.status !== STATUS_NEVER)
    .map((a) => ({
      agent_id: a.id,
      hostname: hostnameOf(a),
      criticality: DEFAULT_CRITICALITY,
      exposure: DEFAULT_EXPOSURE,
    }));
  return {
    tenant: opts.tenant,
    agents: migrationAgents,
    skipped,
    managerConfigSnippet: managerConfigSnippet(opts.ingestUrl),
  };
}
