import { createHash } from 'node:crypto';
import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool, PoolClient } from 'pg';

// Espace de noms des verrous consultatifs de Vigie (premier int4 de la clé),
// pour ne pas entrer en collision avec d'autres usages d'advisory locks.
const ADVISORY_NAMESPACE = 0x7669; // 'vi'
const HASH_SEED = 0x811c9dc5; // base FNV-1a 32 bits (offset basis)
const HASH_PRIME = 0x01000193; // premier FNV-1a 32 bits

// Dérive une clé int32 stable à partir d'un nom de verrou (FNV-1a, sans boucle).
function advisoryKey(name: string): number {
  return Array.from(name).reduce((h, ch) => Math.imul(h ^ ch.charCodeAt(0), HASH_PRIME) | 0, HASH_SEED);
}

export interface ExportLogRow {
  id: string;
  actor: string;
  index_digest: string;
  reports: number;
  manifest_digest: string | null;
  at: Date;
  prev_hash: string | null;
  entry_hash: string;
}

export interface AnchorLogRow {
  id: string;
  head_hash: string;
  archived: boolean;
  object_key: string | null;
  signed: boolean;
  timestamped: boolean;
  at: Date;
}

// Ligne du journal chaîné avec `at` normalisé en ISO (base du hash reproductible).
export interface ExportChainRow {
  id: string;
  actor: string;
  index_digest: string;
  reports: number;
  manifest_digest: string | null;
  at: string;
  prev_hash: string | null;
  entry_hash: string;
}

const EXPORT_LOG_LOCK = advisoryKey('export-log-append'); // sérialise l'ajout à la chaîne

export interface ExportLogHead {
  head_hash: string | null; // entry_hash du dernier maillon (null si chaîne vide)
  last_id: string | null;
  count: number;
}

/**
 * Empreinte d'une ligne du journal d'exports dans le registre chaîné :
 * sha256(prev_hash || contenu canonique). Déterministe et reproductible — même
 * primitive au moment de l'ajout et de la vérification.
 */
export function exportEntryHash(
  prevHash: string | null,
  row: { actor: string; index_digest: string; reports: number; manifest_digest: string | null; at: string },
): string {
  const canonical = JSON.stringify({
    actor: row.actor,
    index_digest: row.index_digest,
    reports: row.reports,
    manifest_digest: row.manifest_digest,
    at: row.at,
  });
  return createHash('sha256')
    .update(`${prevHash ?? ''}\n${canonical}`, 'utf8')
    .digest('hex');
}

export interface ParcMetrics {
  tenants: number;
  issued: number; // tenants ayant émis >= 1 relevé
  archived: number; // tenants dont la dernière émission est archivée
  unarchived: number; // émis mais dernière émission non archivée (signal d'alerte)
  neverIssued: number;
  issuances: number; // total de lignes au registre d'émissions
  lastAt: Date | null; // date de la dernière émission (archivage figé si trop ancienne)
}

export interface CtiMetrics {
  total: number; // signaux CTI enregistrés (global, inter-tenant)
  stale: number; // signaux périmés (updated_at au-delà du seuil) — signal d'alerte
}

export interface SlaParcMetrics {
  open: number; // vulnérabilités ouvertes soumises au SLA (tout le parc)
  overdue: number; // en dépassement d'échéance — signal d'alerte
  dueSoon: number; // échéance dans la fenêtre (proche)
}

export interface IncidentSlaParcMetrics {
  open: number; // incidents en attente de prise en charge (tout le parc)
  overdue: number; // délai d'acquittement dépassé — signal d'alerte
  dueSoon: number; // échéance d'acquittement proche
}

export interface IncidentLifecycleParcMetrics {
  mttaMinutes: number | null; // temps moyen d'acquittement (null si aucun échantillon)
  mttrMinutes: number | null; // temps moyen de résolution (null si aucun échantillon)
  resolved: number; // incidents résolus (tout le parc)
  resolutionOverdue: number; // résolutions en dépassement — signal d'alerte
  unassignedOpen: number; // incidents ouverts sans analyste assigné
}

export interface VulnRemediationParcMetrics {
  mttrMinutes: number | null; // temps moyen de remédiation (null si aucun échantillon)
  remediated: number; // vulnérabilités remédiées (tout le parc)
  open: number; // vulnérabilités ouvertes (non corrigées, non acceptées)
  unassignedOpen: number; // vulnérabilités ouvertes sans responsable assigné
}

export interface WebhookDeliveryParcMetrics {
  attempts: number; // tentatives de livraison webhook (tout le parc)
  failures: number; // tentatives échouées (non 2xx / réseau)
  pendingBackoff: number; // notifications en attente de ré-essai (backoff en cours)
  webhooksConfigured: number; // tenants avec un webhook configuré
}

/**
 * Accès PostgreSQL scopé au tenant. La connexion utilise un rôle NON
 * superutilisateur (sinon la RLS serait contournée). Chaque unité de travail
 * ouvre une transaction et pose `app.tenant` en LOCAL : toutes les requêtes à
 * l'intérieur sont filtrées par la politique RLS (cf. packages/db/schema.sql).
 *
 * Haute disponibilité (séparation lecture/écriture) :
 *  - writePool  -> PRIMAIRE (service `-rw` du cluster PostgreSQL). Écritures et
 *    résolution d'agent.
 *  - readPool   -> RÉPLICAS (service `-ro`, actif/actif en lecture) si
 *    PG_RO_HOST est défini ; sinon repli sur le primaire. Les lectures passent
 *    par une transaction READ ONLY (jamais d'écriture accidentelle sur un
 *    réplica, et montée en charge des lectures).
 */
@Injectable()
export class DbService implements OnModuleDestroy {
  private readonly writePool = new Pool(); // PG* (PGHOST=service -rw, PGUSER=vigie_app…)
  private readonly readHost = process.env.PG_RO_HOST;
  private readonly readPool: Pool = this.readHost
    ? new Pool({ host: this.readHost, port: process.env.PG_RO_PORT ? Number(process.env.PG_RO_PORT) : undefined })
    : this.writePool;

  async onModuleDestroy(): Promise<void> {
    await this.writePool.end();
    if (this.readPool !== this.writePool) await this.readPool.end();
  }

  /** Sonde de disponibilité (readiness) : le PRIMAIRE répond-il ? Sans tenant. */
  async ping(): Promise<void> {
    await this.writePool.query('SELECT 1');
  }

  /**
   * Métriques d'archivage du parc (comptes agrégés inter-tenant). Via la fonction
   * SECURITY DEFINER parc_archival_metrics() : ne renvoie que des COMPTES, jamais
   * de données tenant. Alimente l'endpoint Prometheus /metrics.
   */
  async parcMetrics(): Promise<ParcMetrics> {
    const r = await this.writePool.query<{
      tenants: string;
      issued: string;
      archived: string;
      unarchived: string;
      never_issued: string;
      issuances: string;
      last_at: Date | null;
    }>('SELECT * FROM parc_archival_metrics()');
    const row = r.rows[0];
    return {
      tenants: Number(row.tenants),
      issued: Number(row.issued),
      archived: Number(row.archived),
      unarchived: Number(row.unarchived),
      neverIssued: Number(row.never_issued),
      issuances: Number(row.issuances),
      lastAt: row.last_at,
    };
  }

  /**
   * Posture de fraîcheur du renseignement (CTI), AGRÉGÉE sur toute la table
   * globale `cti_signal` (aucune donnée tenant). `thresholdSeconds` : au-delà,
   * un signal est compté comme périmé. Alimente /metrics (gauges + alerte).
   */
  async ctiFreshnessSummary(thresholdSeconds: number): Promise<CtiMetrics> {
    const r = await this.writePool.query<{ total: string; stale: string }>(
      `SELECT count(*)::text AS total,
              count(*) FILTER (WHERE updated_at < now() - make_interval(secs => $1))::text AS stale
         FROM cti_signal`,
      [thresholdSeconds],
    );
    const row = r.rows[0];
    return { total: Number(row.total), stale: Number(row.stale) };
  }

  /**
   * Métriques SLA AGRÉGÉES de tout le parc (via la fonction SECURITY DEFINER
   * parc_sla_metrics : ne renvoie que des comptes, jamais de données tenant).
   * `thresholdSeconds` : fenêtre « échéance proche ». Alimente /metrics + alerte.
   */
  async parcSlaMetrics(thresholdSeconds: number): Promise<SlaParcMetrics> {
    const r = await this.writePool.query<{ open: string; overdue: string; due_soon: string }>(
      'SELECT open, overdue, due_soon FROM parc_sla_metrics($1)',
      [thresholdSeconds],
    );
    const row = r.rows[0];
    return { open: Number(row.open), overdue: Number(row.overdue), dueSoon: Number(row.due_soon) };
  }

  /**
   * Métriques SLA d'acquittement des incidents AGRÉGÉES de tout le parc (via la
   * fonction SECURITY DEFINER parc_incident_sla_metrics : comptes uniquement).
   */
  async parcIncidentSlaMetrics(thresholdSeconds: number): Promise<IncidentSlaParcMetrics> {
    const r = await this.writePool.query<{ open: string; overdue: string; due_soon: string }>(
      'SELECT open, overdue, due_soon FROM parc_incident_sla_metrics($1)',
      [thresholdSeconds],
    );
    const row = r.rows[0];
    return { open: Number(row.open), overdue: Number(row.overdue), dueSoon: Number(row.due_soon) };
  }

  /**
   * Métriques de CYCLE DE VIE des incidents AGRÉGÉES de tout le parc (MTTA/MTTR,
   * résolutions, dépassements, non-assignés) via la fonction SECURITY DEFINER
   * parc_incident_lifecycle_metrics : moyennes et comptes uniquement. MTTA/MTTR
   * null si l'échantillon est vide (aucune moyenne à publier).
   */
  async parcIncidentLifecycleMetrics(): Promise<IncidentLifecycleParcMetrics> {
    const r = await this.writePool.query<{
      mtta_minutes: string | null;
      mttr_minutes: string | null;
      resolved: string;
      resolution_overdue: string;
      unassigned_open: string;
    }>(
      'SELECT mtta_minutes, mttr_minutes, resolved, resolution_overdue, unassigned_open FROM parc_incident_lifecycle_metrics()',
    );
    const row = r.rows[0];
    return {
      mttaMinutes: row.mtta_minutes === null ? null : Number(row.mtta_minutes),
      mttrMinutes: row.mttr_minutes === null ? null : Number(row.mttr_minutes),
      resolved: Number(row.resolved),
      resolutionOverdue: Number(row.resolution_overdue),
      unassignedOpen: Number(row.unassigned_open),
    };
  }

  /**
   * Métriques de REMÉDIATION des vulnérabilités AGRÉGÉES de tout le parc (MTTR,
   * remédiées, ouvertes, non-assignées) via la fonction SECURITY DEFINER
   * parc_vuln_remediation_metrics : moyennes et comptes uniquement. MTTR null si
   * l'échantillon est vide (aucune moyenne à publier).
   */
  async parcVulnRemediationMetrics(): Promise<VulnRemediationParcMetrics> {
    const r = await this.writePool.query<{
      mttr_minutes: string | null;
      remediated: string;
      open: string;
      unassigned_open: string;
    }>('SELECT mttr_minutes, remediated, open, unassigned_open FROM parc_vuln_remediation_metrics()');
    const row = r.rows[0];
    return {
      mttrMinutes: row.mttr_minutes === null ? null : Number(row.mttr_minutes),
      remediated: Number(row.remediated),
      open: Number(row.open),
      unassignedOpen: Number(row.unassigned_open),
    };
  }

  /**
   * Santé de LIVRAISON webhook AGRÉGÉE sur tout le parc via la fonction SECURITY
   * DEFINER parc_webhook_delivery_metrics : comptes uniquement (tentatives, échecs,
   * notifications en attente de ré-essai, webhooks configurés), jamais de donnée
   * tenant. Alimente /metrics pour superviser la distribution sans franchir la RLS.
   */
  async parcWebhookDeliveryMetrics(): Promise<WebhookDeliveryParcMetrics> {
    const r = await this.writePool.query<{
      attempts: string;
      failures: string;
      pending_backoff: string;
      webhooks_configured: string;
    }>('SELECT attempts, failures, pending_backoff, webhooks_configured FROM parc_webhook_delivery_metrics()');
    const row = r.rows[0];
    return {
      attempts: Number(row.attempts),
      failures: Number(row.failures),
      pendingBackoff: Number(row.pending_backoff),
      webhooksConfigured: Number(row.webhooks_configured),
    };
  }

  /**
   * Enregistre un export du coffre au journal append-only (piste d'audit
   * plateforme : qui a extrait quoi et quand). Table globale, hors RLS.
   */
  async recordExport(
    actor: string,
    indexDigest: string,
    reports: number,
    manifestDigest: string | null,
  ): Promise<ExportLogRow> {
    const client = await this.writePool.connect();
    try {
      await client.query('BEGIN');
      // Sérialise l'ajout à la chaîne : une seule transaction écrit à la fois,
      // sinon deux exports concurrents liraient le même maillon et la forkeraient.
      await client.query('SELECT pg_advisory_xact_lock($1, $2)', [ADVISORY_NAMESPACE, EXPORT_LOG_LOCK]);
      const prev = await client.query<{ entry_hash: string }>('SELECT entry_hash FROM export_log ORDER BY id DESC LIMIT 1');
      const prevHash = prev.rows[0]?.entry_hash ?? null;
      const at = new Date().toISOString();
      const entryHash = exportEntryHash(prevHash, { actor, index_digest: indexDigest, reports, manifest_digest: manifestDigest, at });
      const r = await client.query<ExportLogRow>(
        `INSERT INTO export_log (actor, index_digest, reports, manifest_digest, at, prev_hash, entry_hash)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING id::text, actor, index_digest, reports, manifest_digest, at, prev_hash, entry_hash`,
        [actor, indexDigest, reports, manifestDigest, at, prevHash, entryHash],
      );
      await client.query('COMMIT');
      return r.rows[0];
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  /** Historique des exports (plus récents d'abord). */
  async exportHistory(limit: number): Promise<ExportLogRow[]> {
    const r = await this.writePool.query<ExportLogRow>(
      `SELECT id::text, actor, index_digest, reports, manifest_digest, at, prev_hash, entry_hash
       FROM export_log ORDER BY at DESC LIMIT $1`,
      [limit],
    );
    return r.rows;
  }

  /** Enregistre une tentative d'ancrage (aboutie ou non) dans l'historique. */
  async recordAnchor(row: Omit<AnchorLogRow, 'id' | 'at'>): Promise<AnchorLogRow> {
    const r = await this.writePool.query<AnchorLogRow>(
      `INSERT INTO anchor_log (head_hash, archived, object_key, signed, timestamped)
       VALUES ($1, $2, $3, $4, $5)
       RETURNING id::text, head_hash, archived, object_key, signed, timestamped, at`,
      [row.head_hash, row.archived, row.object_key, row.signed, row.timestamped],
    );
    return r.rows[0];
  }

  /** Horodatage du dernier ancrage RÉUSSI (archived=true), ou null si aucun. */
  async lastAnchorSuccess(): Promise<Date | null> {
    const r = await this.writePool.query<{ at: Date | null }>(
      'SELECT max(at) AS at FROM anchor_log WHERE archived = true',
    );
    return r.rows[0]?.at ?? null;
  }

  /** Historique des ancrages (plus récents d'abord). */
  async anchorHistory(limit: number): Promise<AnchorLogRow[]> {
    const r = await this.writePool.query<AnchorLogRow>(
      `SELECT id::text, head_hash, archived, object_key, signed, timestamped, at
       FROM anchor_log ORDER BY at DESC LIMIT $1`,
      [limit],
    );
    return r.rows;
  }

  /** Tête du registre chaîné : dernier entry_hash, id, et nombre de maillons. */
  async exportLogHead(): Promise<ExportLogHead> {
    const r = await this.writePool.query<{ head_hash: string | null; last_id: string | null; count: string }>(
      `SELECT (SELECT entry_hash FROM export_log ORDER BY id DESC LIMIT 1) AS head_hash,
              (SELECT id::text   FROM export_log ORDER BY id DESC LIMIT 1) AS last_id,
              (SELECT count(*)   FROM export_log) AS count`,
    );
    const row = r.rows[0];
    return { head_hash: row.head_hash, last_id: row.last_id, count: Number(row.count) };
  }

  /** Journal d'exports en ordre chronologique (ascendant), `at` en ISO, pour la
   *  vérification du chaînage. */
  async exportChain(): Promise<ExportChainRow[]> {
    const r = await this.writePool.query<ExportLogRow>(
      `SELECT id::text, actor, index_digest, reports, manifest_digest, at, prev_hash, entry_hash
       FROM export_log ORDER BY id ASC`,
    );
    return r.rows.map((row) => ({ ...row, at: row.at.toISOString() }));
  }

  /** Vrai si le nœud PostgreSQL atteint est un STANDBY (en récupération). */
  async inRecovery(): Promise<boolean> {
    const r = await this.writePool.query<{ r: boolean }>('SELECT pg_is_in_recovery() AS r');
    return r.rows[0].r;
  }

  /** Vrai si un hôte de réplicas en lecture est configuré (actif/actif en lecture). */
  hasReadReplicas(): boolean {
    return this.readPool !== this.writePool;
  }

  /**
   * Exécute `fn` SOUS LEADERSHIP : pose un verrou consultatif PostgreSQL de
   * transaction (`pg_try_advisory_xact_lock`) partagé par toutes les répliques
   * de l'API. Une seule réplique l'obtient à un instant donné ; les autres
   * voient `ran=false` et s'abstiennent — c'est ainsi qu'un travail SINGLETON
   * (purge, émission groupée, balayage) ne s'exécute qu'une fois en actif/actif.
   * Le verrou de transaction est libéré automatiquement au COMMIT/ROLLBACK :
   * aucun verrou fantôme même si la réplique meurt pendant le travail.
   */
  async withLeadership<T>(lockName: string, fn: () => Promise<T>): Promise<{ ran: boolean; result?: T }> {
    const client = await this.writePool.connect();
    try {
      await client.query('BEGIN');
      const got = await client.query<{ locked: boolean }>(
        'SELECT pg_try_advisory_xact_lock($1, $2) AS locked',
        [ADVISORY_NAMESPACE, advisoryKey(lockName)],
      );
      if (!got.rows[0].locked) {
        await client.query('ROLLBACK');
        return { ran: false };
      }
      const result = await fn();
      await client.query('COMMIT');
      return { ran: true, result };
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }

  /**
   * Crée un tenant (opération PLATEFORME, hors RLS). Slug unique : un slug déjà
   * pris renvoie null (conflit). Le format est contrôlé par la contrainte DB.
   */
  async createTenant(slug: string, name: string): Promise<{ id: string } | null> {
    const r = await this.writePool.query<{ id: string }>(
      'INSERT INTO tenant (slug, name) VALUES ($1, $2) ON CONFLICT (slug) DO NOTHING RETURNING id',
      [slug, name],
    );
    return r.rows.length > 0 ? { id: r.rows[0].id } : null;
  }

  async listTenants(): Promise<{ id: string; slug: string; name: string; status: string; created_at: Date }[]> {
    const r = await this.writePool.query<{ id: string; slug: string; name: string; status: string; created_at: Date }>(
      'SELECT id, slug, name, status, created_at FROM tenant ORDER BY created_at DESC',
    );
    return r.rows;
  }

  /** Renseignement CTI GLOBAL par CVE (hors tenant). Écriture gardée par rôle au niveau API. */
  async upsertCti(cve: string, kev: boolean, exploited: boolean, epss: number | null): Promise<void> {
    await this.writePool.query(
      `INSERT INTO cti_signal (cve, kev, exploited, epss) VALUES ($1, $2, $3, $4)
       ON CONFLICT (cve) DO UPDATE SET kev = EXCLUDED.kev, exploited = EXCLUDED.exploited,
         epss = EXCLUDED.epss, updated_at = now()`,
      [cve, kev, exploited, epss],
    );
  }

  /**
   * Upsert d'un LOT de signaux CTI en une seule instruction (donc atomique : tout
   * ou rien). Le lot doit être pré-validé et dédoublonné (une même CVE deux fois
   * ferait échouer ON CONFLICT). Renvoie le nombre de lignes écrites.
   */
  async upsertCtiBatch(
    signals: readonly { cve: string; kev: boolean; exploited: boolean; epss: number | null }[],
  ): Promise<number> {
    const COLS = 4;
    const colOffsets = Array.from({ length: COLS }, (_c, k) => k);
    const values = signals.flatMap((s) => [s.cve, s.kev, s.exploited, s.epss]);
    const tuples = signals
      .map((_s, i) => `(${colOffsets.map((k) => `$${i * COLS + k + 1}`).join(', ')})`)
      .join(', ');
    const r = await this.writePool.query(
      `INSERT INTO cti_signal (cve, kev, exploited, epss) VALUES ${tuples}
       ON CONFLICT (cve) DO UPDATE SET kev = EXCLUDED.kev, exploited = EXCLUDED.exploited,
         epss = EXCLUDED.epss, updated_at = now()`,
      values,
    );
    return r.rowCount ?? 0;
  }

  async getCti(
    cve: string,
  ): Promise<{ kev: boolean; exploited: boolean; epss: number | null; updated_at: string } | null> {
    const r = await this.writePool.query<{
      kev: boolean;
      exploited: boolean;
      epss: string | null;
      updated_at: Date;
    }>('SELECT kev, exploited, epss, updated_at FROM cti_signal WHERE cve = $1', [cve]);
    if (r.rows.length === 0) return null;
    const row = r.rows[0];
    return {
      kev: row.kev,
      exploited: row.exploited,
      epss: row.epss === null ? null : Number(row.epss),
      updated_at: row.updated_at.toISOString(),
    };
  }

  /**
   * Résout le tenant (et l'actif) d'un agent. C'est LA requête inter-tenant,
   * faite AVANT de connaître le tenant : la table `agent` n'a pas de RLS et
   * sert à déterminer le tenant d'une alerte entrante. Toutes les écritures qui
   * suivent passent par withTenant() et sont donc filtrées par la RLS.
   */
  /**
   * Résout un tenant par son slug (identifiant stable porté par les enveloppes
   * SENTINEL). Rend l'UUID interne et le statut, ou null si inconnu. Table `tenant`
   * hors RLS : la validation d'appartenance se fait ici, comme pour resolveAgent.
   */
  async resolveTenantBySlug(slug: string): Promise<{ id: string; status: string } | null> {
    const r = await this.writePool.query<{ id: string; status: string }>(
      'SELECT id, status FROM tenant WHERE slug = $1',
      [slug],
    );
    return r.rows[0] ?? null;
  }

  async resolveAgent(agentId: string): Promise<{ tenant: string; assetId: string | null } | null> {
    const r = await this.writePool.query<{ tenant_id: string; asset_id: string | null }>(
      'SELECT tenant_id, asset_id FROM agent WHERE agent_id = $1',
      [agentId],
    );
    if (r.rows.length === 0) return null;
    return { tenant: r.rows[0].tenant_id, assetId: r.rows[0].asset_id };
  }

  /**
   * Enrôle (ou ré-enrôle) un agent pour UN tenant donné. `agent` étant hors RLS,
   * l'isolation est imposée ici : l'upsert ne met à jour la ligne QUE si elle
   * appartient déjà au même tenant (`WHERE agent.tenant_id = EXCLUDED.tenant_id`).
   * Un agent_id déjà détenu par un autre tenant => 0 ligne => 'conflict' (409) :
   * un tenant ne peut pas revendiquer l'agent d'un autre.
   * `(xmax = 0)` distingue l'insertion (created) de la mise à jour (updated).
   */
  async enrollAgent(
    tenantId: string,
    agentId: string,
    assetId: string | null,
  ): Promise<{ status: 'created' | 'updated' | 'conflict'; assetId: string | null }> {
    const r = await this.writePool.query<{ inserted: boolean; asset_id: string | null }>(
      `INSERT INTO agent (agent_id, tenant_id, asset_id) VALUES ($1, $2, $3)
       ON CONFLICT (agent_id) DO UPDATE SET asset_id = EXCLUDED.asset_id
         WHERE agent.tenant_id = EXCLUDED.tenant_id
       RETURNING (xmax = 0) AS inserted, asset_id`,
      [agentId, tenantId, assetId],
    );
    if (r.rows.length === 0) return { status: 'conflict', assetId: null };
    return { status: r.rows[0].inserted ? 'created' : 'updated', assetId: r.rows[0].asset_id };
  }

  async listAgents(tenantId: string): Promise<{ agent_id: string; asset_id: string | null; enrolled_at: Date }[]> {
    const r = await this.writePool.query<{ agent_id: string; asset_id: string | null; enrolled_at: Date }>(
      'SELECT agent_id, asset_id, enrolled_at FROM agent WHERE tenant_id = $1 ORDER BY enrolled_at DESC',
      [tenantId],
    );
    return r.rows;
  }

  /** Unité de travail en ÉCRITURE (primaire), transaction tenant-scopée. */
  async withTenant<T>(tenantId: string, fn: (c: PoolClient) => Promise<T>): Promise<T> {
    return this.runTenant(this.writePool, tenantId, fn, false);
  }

  /**
   * Unité de travail en LECTURE SEULE, routée vers les réplicas (actif/actif en
   * lecture) quand ils sont configurés. La transaction READ ONLY rejette toute
   * écriture : garde-fou contre un write accidentel sur un réplica.
   */
  async withTenantRead<T>(tenantId: string, fn: (c: PoolClient) => Promise<T>): Promise<T> {
    return this.runTenant(this.readPool, tenantId, fn, true);
  }

  private async runTenant<T>(
    pool: Pool,
    tenantId: string,
    fn: (c: PoolClient) => Promise<T>,
    readOnly: boolean,
  ): Promise<T> {
    const client = await pool.connect();
    try {
      await client.query(readOnly ? 'BEGIN READ ONLY' : 'BEGIN');
      // set_config(..., true) == SET LOCAL : limité à la transaction. Paramétré.
      await client.query('SELECT set_config($1, $2, true)', ['app.tenant', tenantId]);
      const result = await fn(client);
      await client.query('COMMIT');
      return result;
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
  }
}
