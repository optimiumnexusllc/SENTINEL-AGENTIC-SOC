import { test } from 'node:test';
import assert from 'node:assert/strict';
import { planMigration } from '../src/migrate.ts';
import type { WazuhAgent } from '../src/types.ts';

const INGEST = 'https://vigie.example/v1/ingest/wazuh';
const TENANT = 'tenant-demo';

const AGENTS: WazuhAgent[] = [
  { id: '001', name: 'srv-a', status: 'active' },
  { id: '002', name: '', ip: '10.0.0.2', status: 'disconnected' },
  { id: '003', name: 'srv-c', status: 'never_connected' },
];
const EXPECTED_MIGRATED = 2;

test('planifie l’adoption : agents -> entrées d’import, hôte déduit', () => {
  const plan = planMigration(AGENTS, { tenant: TENANT, ingestUrl: INGEST });
  assert.equal(plan.tenant, TENANT);
  assert.equal(plan.agents.length, EXPECTED_MIGRATED);
  assert.equal(plan.agents[0]?.hostname, 'srv-a');
  assert.equal(plan.agents[1]?.hostname, '10.0.0.2'); // repli sur l'IP si pas de nom
});

test('écarte les agents jamais connectés (listés pour revue)', () => {
  const plan = planMigration(AGENTS, { tenant: TENANT, ingestUrl: INGEST });
  assert.equal(plan.skipped.length, 1);
  assert.equal(plan.skipped[0]?.agent_id, '003');
});

test('produit un gabarit de transfert vers l’ingestion Vigie', () => {
  const plan = planMigration(AGENTS, { tenant: TENANT, ingestUrl: INGEST });
  assert.ok(plan.managerConfigSnippet.includes(INGEST));
  assert.ok(plan.managerConfigSnippet.includes('custom-vigie'));
});
