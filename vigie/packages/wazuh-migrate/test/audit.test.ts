import { test } from 'node:test';
import assert from 'node:assert/strict';
import { auditWazuh } from '../src/audit.ts';
import type { WazuhAgent, WazuhConfigFlags } from '../src/types.ts';

const SECURE: WazuhConfigFlags = {
  vulnerabilityDetector: true,
  fileIntegrityMonitoring: true,
  tlsEnrollment: true,
  authdPassword: true,
};

const AGENTS: WazuhAgent[] = [
  { id: '001', name: 'srv-a', status: 'active', version: 'Wazuh v4.14.0' },
  { id: '002', name: 'srv-b', status: 'disconnected', version: 'Wazuh v4.14.0' },
  { id: '003', name: 'srv-c', status: 'never_connected' },
  { id: '004', name: 'srv-d', status: 'active', version: 'Wazuh v4.9.0' }, // en retard
];
const EXPECTED_TOTAL = 4;
const EXPECTED_ACTIVE = 2;

function ids(report: ReturnType<typeof auditWazuh>): string[] {
  return report.findings.map((f) => f.id);
}

test('inventorie les agents par état', () => {
  const r = auditWazuh({ version: '4.14.0' }, AGENTS, SECURE);
  assert.equal(r.agents.total, EXPECTED_TOTAL);
  assert.equal(r.agents.active, EXPECTED_ACTIVE);
  assert.equal(r.agents.disconnected, 1);
  assert.equal(r.agents.neverConnected, 1);
  assert.equal(r.agents.outdated, 1); // srv-d en 4.9
  assert.equal(r.manager.supported, true);
});

test('remonte les constats de configuration dangereuse', () => {
  const insecure: WazuhConfigFlags = {
    vulnerabilityDetector: false,
    fileIntegrityMonitoring: false,
    tlsEnrollment: false,
    authdPassword: false,
  };
  const found = ids(auditWazuh({ version: '4.14.0' }, [], insecure));
  assert.ok(found.includes('no-vuln-detector'));
  assert.ok(found.includes('enrollment-no-tls'));
  assert.ok(found.includes('no-fim'));
  assert.ok(found.includes('enrollment-no-password'));
});

test('signale un gestionnaire non supporté (< 4.x)', () => {
  const r = auditWazuh({ version: '3.13.0' }, [], SECURE);
  assert.equal(r.manager.supported, false);
  assert.ok(ids(r).includes('manager-unsupported'));
});

test('signale agents déconnectés / jamais connectés / en retard', () => {
  const found = ids(auditWazuh({ version: '4.14.0' }, AGENTS, SECURE));
  assert.ok(found.includes('agents-disconnected'));
  assert.ok(found.includes('agents-never-connected'));
  assert.ok(found.includes('agents-outdated'));
});
