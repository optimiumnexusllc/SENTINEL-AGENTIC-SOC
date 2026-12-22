import { afterEach, test } from 'node:test';
import assert from 'node:assert/strict';
import { WazuhClient } from '../src/client.ts';

const HTTP_OK = 200;
const realFetch = globalThis.fetch;

afterEach(() => {
  globalThis.fetch = realFetch;
});

function jsonResponse(body: unknown): Response {
  return { status: HTTP_OK, json: async () => body } as unknown as Response;
}

test('authentifie puis lit gestionnaire et agents', async () => {
  globalThis.fetch = (async (input: unknown) => {
    const u = String(input);
    if (u.includes('/security/user/authenticate')) return jsonResponse({ data: { token: 'JWT' } });
    if (u.includes('/manager/info')) return jsonResponse({ data: { affected_items: [{ version: '4.14.0' }] } });
    if (u.includes('/agents')) return jsonResponse({ data: { affected_items: [{ id: '001', name: 'srv-a', status: 'active' }] } });
    return jsonResponse({});
  }) as unknown as typeof fetch;

  const c = new WazuhClient('https://wz.example');
  await c.authenticate('u', 'p');
  const info = await c.getManagerInfo();
  assert.equal(info.version, '4.14.0');
  const agents = await c.getAgents();
  assert.equal(agents.length, 1);
  assert.equal(agents[0]?.id, '001');
});

test('échoue clairement si non authentifié (pas d’échec silencieux)', async () => {
  const c = new WazuhClient('https://wz.example');
  await assert.rejects(
    () => c.getAgents(),
    (err: unknown) => err instanceof Error && err.message.includes('authentifié'),
  );
});
