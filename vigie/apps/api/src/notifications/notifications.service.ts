import { Injectable } from '@nestjs/common';
import { DbService } from '../db/db.service';
import { DashboardService } from '../dashboard/dashboard.service';
import { deriveNotifications, type NotificationState } from './notifications';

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
}
