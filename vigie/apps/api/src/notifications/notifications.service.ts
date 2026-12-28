import { Injectable } from '@nestjs/common';
import { DbService } from '../db/db.service';
import { DashboardService } from '../dashboard/dashboard.service';
import { deriveNotifications, type NotificationState } from './notifications';
import { buildWebhookBody, signWebhook, WEBHOOK_SIGNATURE_HEADER, type WebhookNotification } from './webhook';
import { nextAttemptAt } from './backoff';

const HTTP_OK_MIN = 200;
const HTTP_OK_MAX = 300;
const WEBHOOK_TIMEOUT_MS = 5000;

export interface WebhookConfig {
  configured: boolean;
  url: string | null;
}

/** Ligne candidate à la livraison : notification publique + compteur interne de tentatives. */
interface PendingRow extends WebhookNotification {
  readonly delivery_attempts: number;
}

/** Résultat d'un POST webhook : succès, statut HTTP, erreur éventuelle, durée. */
interface PostOutcome {
  readonly ok: boolean;
  readonly httpStatus: number | null;
  readonly error: string | null;
  readonly durationMs: number;
}

/** Ligne de journal exposée par l'API (jamais le secret, jamais le corps livré). */
export interface WebhookDeliveryRow {
  id: string;
  at: string;
  ok: boolean;
  http_status: number | null;
  error: string | null;
  count: number;
  duration_ms: number;
}

/** Projette une ligne candidate vers les seuls champs publics du corps signé. */
function toWebhookNotification(r: PendingRow): WebhookNotification {
  return { id: r.id, kind: r.kind, severity: r.severity, subject: r.subject, body: r.body, created_at: r.created_at };
}

/** Libellé d'erreur lisible pour le journal, sans fuite de secret. */
function errorLabel(e: unknown): string {
  return e instanceof Error ? e.name : 'erreur reseau';
}

export interface DispatchResult {
  delivered: number;
  failed: number;
  skipped: boolean; // true si aucun webhook n'est configuré
}

export interface RetryResult extends DispatchResult {
  rearmed: number; // notifications ré-armées (backoff effacé) avant re-dispatch
}

export interface NotificationRow {
  id: string;
  kind: string;
  severity: string;
  subject: string;
  body: string;
  created_at: string;
  acknowledged_at: string | null;
}

export interface ScanResult {
  created: number;
  kinds: string[];
}

@Injectable()
export class NotificationsService {
  constructor(
    private readonly db: DbService,
    private readonly dashboard: DashboardService,
  ) {}

  /**
   * Évalue l'état courant du tenant et enregistre les notifications manquantes.
   * IDEMPOTENT : l'index unique partiel (une ouverte par kind) + ON CONFLICT DO
   * NOTHING garantissent qu'un re-scan ne crée aucun doublon. Déterministe avant
   * effet : aucune alerte sans fait mesuré en amont.
   */
  async scan(tenant: string): Promise<ScanResult> {
    const { input, posture } = await this.dashboard.tenantState(tenant);
    const state: NotificationState = {
      posture,
      incidentSla: input.incidentSla,
      vulnSla: input.vulnSla,
      lifecycle: input.incidentLifecycle,
      remediation: input.remediation,
    };
    const intents = deriveNotifications(state);
    if (intents.length === 0) return { created: 0, kinds: [] };
    return this.db.withTenant(tenant, async (c) => {
      // Inserts séquentiels (même connexion) chaînés par reduce — pas de boucle.
      const created = await intents.reduce<Promise<string[]>>(async (accP, intent) => {
        const acc = await accP;
        const r = await c.query<{ kind: string }>(
          `INSERT INTO notification (tenant_id, kind, severity, subject, body)
           VALUES ($1, $2, $3, $4, $5)
           ON CONFLICT (tenant_id, kind) WHERE acknowledged_at IS NULL DO NOTHING
           RETURNING kind`,
          [tenant, intent.kind, intent.severity, intent.subject, intent.body],
        );
        return (r.rowCount ?? 0) > 0 ? [...acc, intent.kind] : acc;
      }, Promise.resolve([]));
      return { created: created.length, kinds: created };
    });
  }

  /**
   * Scan PLATEFORME : évalue et enregistre les notifications pour TOUS les tenants
   * actifs (opération opérateur, planifiée par CronJob). Chaque scan s'exécute
   * sous le contexte RLS de son tenant ; l'énumération lit le registre global
   * (hors RLS). Idempotent par tenant. Retourne l'agrégat et le détail.
   */
  async scanAll(): Promise<{ tenants: number; created: number; per_tenant: { tenant: string; created: number }[] }> {
    const active = (await this.db.listTenants()).filter((t) => t.status === 'active');
    // Scans séquentiels, chaînés par reduce (pas de boucle) ; chacun isolé par tenant.
    const perTenant = await active.reduce<Promise<{ tenant: string; created: number }[]>>(async (accP, t) => {
      const acc = await accP;
      const r = await this.scan(t.id);
      return [...acc, { tenant: t.id, created: r.created }];
    }, Promise.resolve([]));
    const created = perTenant.reduce((sum, r) => sum + r.created, 0);
    return { tenants: active.length, created, per_tenant: perTenant };
  }

  /**
   * Configure le webhook de livraison du tenant (URL + secret de signature). Le
   * secret n'est jamais relu par l'API. Crée la ligne de profil si absente.
   */
  setWebhook(tenant: string, url: string, secret: string): Promise<void> {
    return this.db.withTenant(tenant, async (c) => {
      await c.query(
        `INSERT INTO tenant_profile (tenant_id, webhook_url, webhook_secret, updated_at)
         VALUES ($1, $2, $3, now())
         ON CONFLICT (tenant_id) DO UPDATE SET webhook_url = $2, webhook_secret = $3, updated_at = now()`,
        [tenant, url, secret],
      );
    });
  }

  /** État de configuration du webhook (URL visible, SECRET jamais renvoyé). */
  getWebhook(tenant: string): Promise<WebhookConfig> {
    return this.db.withTenantRead(tenant, async (c) => {
      const r = await c.query<{ webhook_url: string | null; webhook_secret: string | null }>(
        'SELECT webhook_url, webhook_secret FROM tenant_profile',
      );
      const row = r.rows[0];
      const configured = row !== undefined && row.webhook_url !== null && row.webhook_secret !== null;
      return { configured, url: row?.webhook_url ?? null };
    });
  }

  /**
   * Journal de livraison du tenant : une ligne par tentative de POST (succès ou
   * échec), la plus récente d'abord. Cloisonné par RLS. N'expose ni secret ni corps.
   */
  deliveries(tenant: string, limit: number): Promise<WebhookDeliveryRow[]> {
    return this.db.withTenantRead(tenant, async (c) => {
      const r = await c.query<WebhookDeliveryRow>(
        `SELECT id::text AS id, at::text AS at, ok, http_status, error, count, duration_ms
           FROM webhook_delivery ORDER BY at DESC, id DESC LIMIT $1`,
        [limit],
      );
      return r.rows;
    });
  }

  /**
   * DISPATCHER : livre les notifications ouvertes NON ENCORE livrées du tenant à
   * son webhook, avec une signature HMAC-SHA256 (en-tête X-Vigie-Signature). Marque
   * delivered_at seulement sur réponse 2xx (pas de livraison fantôme). Honnête en
   * cas d'échec : laisse non livré et compte l'échec. No-op si aucun webhook.
   */
  async dispatch(tenant: string): Promise<DispatchResult> {
    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();
    const pending = await this.db.withTenantRead(tenant, async (c) => {
      const cfg = await c.query<{ webhook_url: string | null; webhook_secret: string | null }>(
        'SELECT webhook_url, webhook_secret FROM tenant_profile',
      );
      const row = cfg.rows[0];
      if (row === undefined || row.webhook_url === null || row.webhook_secret === null) return null;
      // Seulement les notifications DUES : jamais livrées, ouvertes, et dont le
      // backoff est échu (next_attempt_at NULL ou passé). Un endpoint en panne
      // n'est donc pas re-sollicité tant que son délai n'est pas écoulé.
      const rows = (
        await c.query<PendingRow>(
          `SELECT id, kind, severity, subject, body, created_at::text AS created_at, delivery_attempts
             FROM notification
            WHERE acknowledged_at IS NULL AND delivered_at IS NULL
              AND (next_attempt_at IS NULL OR next_attempt_at <= now())
            ORDER BY created_at`,
        )
      ).rows;
      return { url: row.webhook_url, secret: row.webhook_secret, rows };
    });
    if (pending === null) return { delivered: 0, failed: 0, skipped: true };
    if (pending.rows.length === 0) return { delivered: 0, failed: 0, skipped: false };

    // Le corps signé ne contient que les champs publics de la notification (jamais
    // le compteur de tentatives interne).
    const payloadRows = pending.rows.map(toWebhookNotification);
    const body = buildWebhookBody(tenant, payloadRows, nowIso);
    const signature = signWebhook(pending.secret, body);
    const ids = pending.rows.map((n) => n.id);
    const attempt = await this.postWebhook(pending.url, body, signature);

    return this.db.withTenant(tenant, async (c) => {
      // Journalise CHAQUE tentative (succès ou échec) pour l'observabilité.
      await c.query(
        `INSERT INTO webhook_delivery (tenant_id, ok, http_status, error, count, duration_ms)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [tenant, attempt.ok, attempt.httpStatus, attempt.error, ids.length, attempt.durationMs],
      );
      if (attempt.ok) {
        await c.query(
          `UPDATE notification SET delivered_at = now(), delivered_channel = 'webhook'
            WHERE id = ANY($1::uuid[]) AND delivered_at IS NULL`,
          [ids],
        );
        return { delivered: ids.length, failed: 0, skipped: false };
      }
      // Échec : incrémente le compteur et repousse la prochaine tentative selon le
      // backoff propre à CHAQUE notification (délai = f(nb d'échecs cumulés + 1)).
      const nextById = pending.rows.map((n) => nextAttemptAt(n.delivery_attempts + 1, nowMs));
      await c.query(
        `UPDATE notification AS n
            SET delivery_attempts = n.delivery_attempts + 1,
                next_attempt_at = u.next_at::timestamptz
           FROM unnest($1::uuid[], $2::timestamptz[]) AS u(id, next_at)
          WHERE n.id = u.id AND n.delivered_at IS NULL`,
        [ids, nextById],
      );
      return { delivered: 0, failed: ids.length, skipped: false };
    });
  }

  /** POST signé vers le webhook. Mesure statut/erreur/durée. N'émet jamais le secret. */
  private async postWebhook(url: string, body: string, signature: string): Promise<PostOutcome> {
    const startMs = Date.now();
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', [WEBHOOK_SIGNATURE_HEADER]: signature },
        body,
        signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
      });
      const ok = res.status >= HTTP_OK_MIN && res.status < HTTP_OK_MAX;
      return {
        ok,
        httpStatus: res.status,
        error: ok ? null : `HTTP ${res.status}`,
        durationMs: Date.now() - startMs,
      };
    } catch (e) {
      return { ok: false, httpStatus: null, error: errorLabel(e), durationMs: Date.now() - startMs };
    }
  }

  /** Dispatch PLATEFORME : livre pour tous les tenants actifs (CronJob). */
  async dispatchAll(): Promise<{ tenants: number; delivered: number }> {
    const active = (await this.db.listTenants()).filter((t) => t.status === 'active');
    const results = await active.reduce<Promise<number[]>>(async (accP, t) => {
      const acc = await accP;
      const r = await this.dispatch(t.id);
      return [...acc, r.delivered];
    }, Promise.resolve([]));
    return { tenants: active.length, delivered: results.reduce((s, n) => s + n, 0) };
  }

  /** Liste les notifications du tenant (RLS). `openOnly` : non acquittées seulement. */
  list(tenant: string, openOnly: boolean): Promise<NotificationRow[]> {
    return this.db.withTenantRead(tenant, async (c) => {
      const where = openOnly ? 'WHERE acknowledged_at IS NULL' : '';
      const rows = (
        await c.query<{
          id: string;
          kind: string;
          severity: string;
          subject: string;
          body: string;
          created_at: Date;
          acknowledged_at: Date | null;
        }>(
          `SELECT id, kind, severity, subject, body, created_at, acknowledged_at
             FROM notification ${where} ORDER BY created_at DESC`,
        )
      ).rows;
      return rows.map((r) => ({
        id: r.id,
        kind: r.kind,
        severity: r.severity,
        subject: r.subject,
        body: r.body,
        created_at: r.created_at.toISOString(),
        acknowledged_at: r.acknowledged_at === null ? null : r.acknowledged_at.toISOString(),
      }));
    });
  }

  /**
   * Acquitte une notification (clôt l'occurrence ; un nouveau scan pourra en
   * recréer une si le défaut persiste). Idempotent via COALESCE. Audité.
   * RLS -> hors tenant = introuvable. Renvoie false si absente.
   */
  acknowledge(tenant: string, id: string, actor: string): Promise<boolean> {
    return this.db.withTenant(tenant, async (c) => {
      const r = await c.query<{ kind: string }>(
        `UPDATE notification
            SET acknowledged_at = COALESCE(acknowledged_at, now()),
                acknowledged_by = COALESCE(acknowledged_by, $2)
          WHERE id = $1
        RETURNING kind`,
        [id, actor],
      );
      if (r.rowCount === 0) return false;
      await c.query(
        `INSERT INTO audit_log (tenant_id, actor, action, target, detail)
         VALUES ($1, $2, 'notification_ack', 'notification', $3::jsonb)`,
        [tenant, actor, JSON.stringify({ id, kind: r.rows[0].kind })],
      );
      return true;
    });
  }

  /**
   * RÉ-ARME les livraisons en backoff puis re-dispatch immédiatement. Usage
   * opérateur : après correction d'un endpoint webhook en panne, on n'attend pas
   * la fin du délai exponentiel. Efface `next_attempt_at` (remet les notifications
   * ouvertes, non livrées, en attente de ré-essai à l'état « dues ») sans toucher
   * `delivery_attempts` (l'historique d'échecs reste visible). Audité. Puis livre.
   */
  async retryDeliveries(tenant: string, actor: string): Promise<RetryResult> {
    const rearmed = await this.db.withTenant(tenant, async (c) => {
      const r = await c.query(
        `UPDATE notification SET next_attempt_at = NULL
          WHERE delivered_at IS NULL AND acknowledged_at IS NULL AND next_attempt_at IS NOT NULL`,
      );
      const n = r.rowCount ?? 0;
      await c.query(
        `INSERT INTO audit_log (tenant_id, actor, action, target, detail)
         VALUES ($1, $2, 'webhook_delivery_retry', 'notification', $3::jsonb)`,
        [tenant, actor, JSON.stringify({ rearmed: n })],
      );
      return n;
    });
    const result = await this.dispatch(tenant);
    return { ...result, rearmed };
  }
}
