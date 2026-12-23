import { spawn } from 'node:child_process';
import { createServer, type Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { resolve } from 'node:path';

// Chemin du runner réellement monté par le CronJob (source unique).
const RUNNER = resolve(__dirname, '../../../deploy/kustomize/base/jobs/issue-all-runner.mjs');

const EXIT_OK = 0;
const EXIT_FAIL = 1;
const HTTP_OK = 200;
const HTTP_CONFLICT = 409;
const HTTP_ERROR = 500;
const CANDIDATES = 2;

interface RunResult {
  code: number;
  stdout: string;
  stderr: string;
}

function run(env: NodeJS.ProcessEnv): Promise<RunResult> {
  return new Promise((resolvePromise) => {
    const child = spawn('node', [RUNNER], { env: { ...process.env, ...env } });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (d: Buffer) => {
      stdout += d.toString();
    });
    child.stderr.on('data', (d: Buffer) => {
      stderr += d.toString();
    });
    child.on('close', (code) => resolvePromise({ code: code ?? EXIT_FAIL, stdout, stderr }));
  });
}

describe('Runner d’émission groupée planifiée (CronJob)', () => {
  let keycloak: Server;
  let api: Server;
  let tokenStatus = HTTP_OK;
  let issueStatus = HTTP_OK;
  let apiReceivedAuth = '';

  beforeAll(async () => {
    keycloak = createServer((req, res) => {
      res.writeHead(tokenStatus, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ access_token: 'jeton-machine-test' }));
    });
    api = createServer((req, res) => {
      apiReceivedAuth = (req.headers['authorization'] as string) ?? '';
      res.writeHead(issueStatus, { 'Content-Type': 'application/json' });
      res.end(
        JSON.stringify({
          ran: true,
          leader: 'vigie-api-xyz',
          totals: { candidates: CANDIDATES, issued: CANDIDATES, archived: 0, failed: 0 },
        }),
      );
    });
    await new Promise<void>((r) => keycloak.listen(0, '127.0.0.1', r));
    await new Promise<void>((r) => api.listen(0, '127.0.0.1', r));
  });

  afterAll(async () => {
    await new Promise<void>((r) => keycloak.close(() => r()));
    await new Promise<void>((r) => api.close(() => r()));
  });

  const baseEnv = (): NodeJS.ProcessEnv => ({
    OIDC_ISSUER: 'https://sso.test/realms/vigie',
    OIDC_TOKEN_URL: `http://127.0.0.1:${(keycloak.address() as AddressInfo).port}/token`,
    VIGIE_API_URL: `http://127.0.0.1:${(api.address() as AddressInfo).port}`,
    ISSUEALL_CLIENT_ID: 'vigie-issueall',
    ISSUEALL_CLIENT_SECRET: 'secret-test',
  });

  it('obtient un jeton puis déclenche l’émission groupée (exit 0, jeton transmis)', async () => {
    tokenStatus = HTTP_OK;
    issueStatus = HTTP_OK;
    const r = await run(baseEnv());
    expect(r.code).toBe(EXIT_OK);
    expect(r.stdout).toContain('OK leader=vigie-api-xyz');
    expect(apiReceivedAuth).toBe('Bearer jeton-machine-test'); // jeton machine transmis
  });

  it('traite un 409 (leadership détenu ailleurs) comme un no-op (exit 0)', async () => {
    tokenStatus = HTTP_OK;
    issueStatus = HTTP_CONFLICT;
    const r = await run(baseEnv());
    expect(r.code).toBe(EXIT_OK);
    expect(r.stdout).toContain('no-op');
  });

  it('échoue honnêtement (exit 1) si l’obtention du jeton échoue', async () => {
    tokenStatus = HTTP_ERROR;
    issueStatus = HTTP_OK;
    const r = await run(baseEnv());
    expect(r.code).toBe(EXIT_FAIL);
    expect(r.stderr).toContain('jeton');
  });

  it('échoue (exit 1) si une variable requise manque', async () => {
    const env = baseEnv();
    delete env.ISSUEALL_CLIENT_SECRET;
    const r = await run(env);
    expect(r.code).toBe(EXIT_FAIL);
    expect(r.stderr).toContain('ISSUEALL_CLIENT_SECRET');
  });
});
