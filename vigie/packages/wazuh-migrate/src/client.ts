import type { WazuhAgent, WazuhManagerInfo } from './types.ts';

const HTTP_OK_MIN = 200;
const HTTP_OK_MAX = 300;
const DEFAULT_AGENT_LIMIT = 500;

interface AuthEnvelope {
  data?: { token?: string };
}
interface ManagerEnvelope {
  data?: { affected_items?: { version?: string }[]; version?: string };
}
interface AgentEnvelope {
  data?: { affected_items?: WazuhAgent[] };
}

function ok(status: number): boolean {
  return status >= HTTP_OK_MIN && status < HTTP_OK_MAX;
}

/**
 * Client minimal de l'API Wazuh (lecture seule) : authentification puis
 * inventaire du gestionnaire et des agents. Ne modifie jamais l'installation
 * auditée. En production, la vérification TLS doit être active.
 */
export class WazuhClient {
  private token: string | null = null;
  private readonly baseUrl: string;

  constructor(baseUrl: string) {
    this.baseUrl = baseUrl;
  }

  async authenticate(user: string, password: string): Promise<void> {
    const creds = Buffer.from(`${user}:${password}`).toString('base64');
    const res = await fetch(`${this.baseUrl}/security/user/authenticate`, {
      method: 'POST',
      headers: { Authorization: `Basic ${creds}` },
    });
    if (!ok(res.status)) throw new Error(`authentification Wazuh: ${res.status}`);
    const body = (await res.json()) as AuthEnvelope;
    const token = body.data?.token;
    if (!token) throw new Error('réponse d’authentification Wazuh sans jeton');
    this.token = token;
  }

  private authHeaders(): Record<string, string> {
    if (!this.token) throw new Error('client Wazuh non authentifié');
    return { Authorization: `Bearer ${this.token}`, Accept: 'application/json' };
  }

  async getManagerInfo(): Promise<WazuhManagerInfo> {
    const res = await fetch(`${this.baseUrl}/manager/info`, { headers: this.authHeaders() });
    if (!ok(res.status)) throw new Error(`manager/info Wazuh: ${res.status}`);
    const body = (await res.json()) as ManagerEnvelope;
    const version = body.data?.affected_items?.[0]?.version ?? body.data?.version;
    if (!version) throw new Error('version du gestionnaire introuvable');
    return { version };
  }

  async getAgents(limit: number = DEFAULT_AGENT_LIMIT): Promise<WazuhAgent[]> {
    const res = await fetch(`${this.baseUrl}/agents?limit=${limit}`, { headers: this.authHeaders() });
    if (!ok(res.status)) throw new Error(`agents Wazuh: ${res.status}`);
    const body = (await res.json()) as AgentEnvelope;
    return body.data?.affected_items ?? [];
  }
}
