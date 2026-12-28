/**
 * LIVRAISON PAR WEBHOOK des notifications. Module pur : construit un corps JSON
 * STABLE (déterministe) et le signe en HMAC-SHA256 avec le secret du tenant, de
 * sorte que le destinataire puisse vérifier l'authenticité et l'intégrité. Aucune
 * E/S ici (le POST réseau est fait par le dispatcher), donc entièrement testable.
 */
import { createHmac } from 'node:crypto';

export const WEBHOOK_SIGNATURE_HEADER = 'X-Vigie-Signature';
const SIG_SCHEME = 'sha256=';

export interface WebhookNotification {
  readonly id: string;
  readonly kind: string;
  readonly severity: string;
  readonly subject: string;
  readonly body: string;
  readonly created_at: string;
}

export interface WebhookPayload {
  readonly tenant: string;
  readonly generated_at: string;
  readonly count: number;
  readonly notifications: readonly WebhookNotification[];
}

/**
 * Corps JSON canonique d'une livraison. Les notifications sont triées par id pour
 * un rendu stable (même ensemble → même octets → même signature), indépendant de
 * l'ordre de lecture en base.
 */
export function buildWebhookBody(tenant: string, notifications: readonly WebhookNotification[], generatedAt: string): string {
  const sorted = [...notifications].sort((a, b) => a.id.localeCompare(b.id));
  const payload: WebhookPayload = {
    tenant,
    generated_at: generatedAt,
    count: sorted.length,
    notifications: sorted,
  };
  return JSON.stringify(payload);
}

/** Signature HMAC-SHA256 du corps, préfixée du schéma (ex. `sha256=ab12…`). */
export function signWebhook(secret: string, body: string): string {
  return SIG_SCHEME + createHmac('sha256', secret).update(body, 'utf8').digest('hex');
}

/** Vérifie une signature (utilitaire côté destinataire / tests). */
export function verifyWebhook(secret: string, body: string, signature: string): boolean {
  const expected = signWebhook(secret, body);
  // Comparaison simple : les deux chaînes sont de longueur fixe (hex de HMAC).
  return expected.length === signature.length && expected === signature;
}
