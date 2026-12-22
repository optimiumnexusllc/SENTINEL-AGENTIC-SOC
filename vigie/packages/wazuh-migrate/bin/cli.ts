#!/usr/bin/env node
// CLI d'audit + migration Wazuh -> Vigie.
//   vigie-wazuh-migrate --wazuh-url https://wz:55000 --user U --pass P \
//     --vigie-url https://vigie --vigie-token T --tenant <uuid> [--apply]
// Sans --apply : audit + plan affichés (aucune modification). Avec --apply :
// importe les agents dans Vigie via /v1/admin/agents/import.
import { auditWazuh } from '../src/audit.ts';
import { WazuhClient } from '../src/client.ts';
import { planMigration } from '../src/migrate.ts';
import type { WazuhConfigFlags } from '../src/types.ts';

const PREFIX = '--';
const HTTP_OK_MIN = 200;
const HTTP_OK_MAX = 300;
const ARGV_START = 2; // node, script, puis les arguments
const JSON_INDENT = 2;

function parseArgs(argv: string[]): Map<string, string> {
  return argv.reduce((m, tok, i) => {
    if (tok.startsWith(PREFIX)) {
      const next = argv[i + 1];
      m.set(tok.slice(PREFIX.length), next !== undefined && !next.startsWith(PREFIX) ? next : 'true');
    }
    return m;
  }, new Map<string, string>());
}

function flag(args: Map<string, string>, name: string): boolean {
  // Drapeau de config : vrai par défaut, désactivé par --no-<name>.
  return args.get(`no-${name}`) !== 'true';
}

function require1(args: Map<string, string>, name: string): string {
  const v = args.get(name);
  if (!v) throw new Error(`argument --${name} requis`);
  return v;
}

async function main(): Promise<void> {
  const args = parseArgs(process.argv.slice(ARGV_START));
  const client = new WazuhClient(require1(args, 'wazuh-url'));
  await client.authenticate(require1(args, 'user'), require1(args, 'pass'));
  const info = await client.getManagerInfo();
  const agents = await client.getAgents();

  const config: WazuhConfigFlags = {
    vulnerabilityDetector: flag(args, 'vuln-detector'),
    fileIntegrityMonitoring: flag(args, 'fim'),
    tlsEnrollment: flag(args, 'tls'),
    authdPassword: flag(args, 'authd-password'),
  };
  const report = auditWazuh(info, agents, config);
  process.stdout.write(`== Audit Wazuh ==\n${JSON.stringify(report, null, JSON_INDENT)}\n`);

  const tenant = require1(args, 'tenant');
  const vigieUrl = require1(args, 'vigie-url');
  const plan = planMigration(agents, { tenant, ingestUrl: `${vigieUrl}/v1/ingest/wazuh` });
  process.stdout.write(`\n== Plan de migration ==\n${JSON.stringify(plan, null, JSON_INDENT)}\n`);

  if (args.get('apply') !== 'true') {
    process.stdout.write('\n(dry-run : relancer avec --apply pour importer dans Vigie)\n');
    return;
  }
  const res = await fetch(`${vigieUrl}/v1/admin/agents/import`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${require1(args, 'vigie-token')}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ agents: plan.agents }),
  });
  if (res.status < HTTP_OK_MIN || res.status >= HTTP_OK_MAX) {
    throw new Error(`import Vigie a répondu ${res.status}`);
  }
  process.stdout.write(`\n== Import appliqué ==\n${JSON.stringify(await res.json(), null, JSON_INDENT)}\n`);
}

main().catch((err: unknown) => {
  process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
  process.exitCode = 1;
});
