import type { Band } from './priority';
import type { Incident, NotificationDossier, Vulnerability } from './types';

// Client de l'API Vigie (appels côté SERVEUR uniquement). Le tenant n'apparaît
// JAMAIS dans l'URL ni les en-têtes : il est porté par le jeton d'accès. Toute
// réponse non 2xx lève une erreur (pas d'échec silencieux — CLAUDE.md §4).

const DEFAULT_API_URL = 'http://vigie-api';
const HTTP_OK_MIN = 200;
const HTTP_OK_MAX = 300;
const HTTP_NOT_FOUND = 404;

export function apiBase(): string {
  return process.env.VIGIE_API_URL ?? DEFAULT_API_URL;
}

export function vulnerabilitiesPath(band?: Band): string {
  if (!band) return '/v1/vulnerabilities';
  const params = new URLSearchParams({ band });
  return `/v1/vulnerabilities?${params.toString()}`;
}

export function authHeaders(token: string): Record<string, string> {
  return { Authorization: `Bearer ${token}`, Accept: 'application/json' };
}

export function isOk(status: number): boolean {
  return status >= HTTP_OK_MIN && status < HTTP_OK_MAX;
}

export async function listVulnerabilities(token: string, band?: Band): Promise<Vulnerability[]> {
  const res = await fetch(`${apiBase()}${vulnerabilitiesPath(band)}`, {
    headers: authHeaders(token),
    cache: 'no-store',
  });
  if (!isOk(res.status)) throw new Error(`API vulnérabilités a répondu ${res.status}`);
  return (await res.json()) as Vulnerability[];
}

export function notificationPath(incidentId: string): string {
  return `/v1/incidents/${encodeURIComponent(incidentId)}/notification`;
}

export async function listIncidents(token: string): Promise<Incident[]> {
  const res = await fetch(`${apiBase()}/v1/incidents`, { headers: authHeaders(token), cache: 'no-store' });
  if (!isOk(res.status)) throw new Error(`API incidents a répondu ${res.status}`);
  return (await res.json()) as Incident[];
}

export async function getNotification(token: string, incidentId: string): Promise<NotificationDossier | null> {
  const res = await fetch(`${apiBase()}${notificationPath(incidentId)}`, {
    headers: authHeaders(token),
    cache: 'no-store',
  });
  if (res.status === HTTP_NOT_FOUND) return null; // incident absent ou hors tenant
  if (!isOk(res.status)) throw new Error(`API notification a répondu ${res.status}`);
  return (await res.json()) as NotificationDossier;
}
