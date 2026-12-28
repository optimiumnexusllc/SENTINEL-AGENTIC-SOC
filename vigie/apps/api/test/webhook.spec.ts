import { buildWebhookBody, signWebhook, verifyWebhook, WEBHOOK_SIGNATURE_HEADER, type WebhookNotification } from '../src/notifications/webhook';
import { createHmac } from 'node:crypto';

const SECRET = 'un-secret-de-signature-suffisamment-long';
const AT = '2026-06-01T12:00:00.000Z';
const TENANT = 't-corp';
const TWO = 2;

const n = (id: string, over: Partial<WebhookNotification> = {}): WebhookNotification => ({
  id, kind: 'posture_degraded', severity: 'warning', subject: 'sujet', body: 'corps', created_at: AT, ...over,
});

describe('webhook signing', () => {
  it('corps JSON stable : trié par id, indépendant de l’ordre d’entrée', () => {
    const a = buildWebhookBody(TENANT, [n('b2'), n('a1')], AT);
    const b = buildWebhookBody(TENANT, [n('a1'), n('b2')], AT);
    expect(a).toBe(b);
    const parsed = JSON.parse(a);
    expect(parsed.notifications.map((x: WebhookNotification) => x.id)).toEqual(['a1', 'b2']);
    expect(parsed.count).toBe(TWO);
    expect(parsed.tenant).toBe(TENANT);
  });

  it('signature = sha256= + HMAC-SHA256 hex du corps', () => {
    const body = buildWebhookBody(TENANT, [n('a1')], AT);
    const sig = signWebhook(SECRET, body);
    const expected = 'sha256=' + createHmac('sha256', SECRET).update(body, 'utf8').digest('hex');
    expect(sig).toBe(expected);
  });

  it('déterministe : mêmes entrées -> même signature', () => {
    const body = buildWebhookBody(TENANT, [n('a1'), n('b2')], AT);
    expect(signWebhook(SECRET, body)).toBe(signWebhook(SECRET, body));
  });

  it('verifyWebhook accepte la bonne signature et rejette une altération', () => {
    const body = buildWebhookBody(TENANT, [n('a1')], AT);
    const sig = signWebhook(SECRET, body);
    expect(verifyWebhook(SECRET, body, sig)).toBe(true);
    const tampered = sig.slice(0, -1) + (sig.endsWith('0') ? '1' : '0');
    expect(verifyWebhook(SECRET, body, tampered)).toBe(false);
    expect(verifyWebhook('autre-secret-tout-aussi-long', body, sig)).toBe(false);
  });

  it('expose le nom d’en-tête de signature', () => {
    expect(WEBHOOK_SIGNATURE_HEADER).toBe('X-Vigie-Signature');
  });
});
