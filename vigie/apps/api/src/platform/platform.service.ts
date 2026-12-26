import { Injectable, Logger } from '@nestjs/common';
import { ComplianceService } from '../compliance/compliance.service';
import { ClusterService } from '../cluster/cluster.service';
import { IncidentsService } from '../incidents/incidents.service';
import { TenantsService } from '../tenants/tenants.service';
import { DbService, type ExportLogRow, type AnchorLogRow } from '../db/db.service';
import { createHash } from 'node:crypto';
import { gzipSync } from 'node:zlib';
import { contentDigest, sealDigest, keyFingerprint } from '../compliance/seal';
import { archiveConfigFromEnv, archivePut } from '../compliance/archive';
import { buildTar, type TarEntry } from './tar';
import { buildManifest } from './manifest';
import { buildIndex } from './export-index';
import { verifyChain, type ChainVerifyResult } from './export-chain';
import { buildPosture, type PostureReport } from './posture';
import { buildPlatformHealth, type HealthReport } from './platform-health';
import { CTI_STALE_THRESHOLD_SECONDS } from '../cti/cti-freshness';
import { SLA_DUE_SOON_SECONDS } from '../vulnerabilities/sla';
import { ACK_DUE_SOON_SECONDS } from '../incidents/incident-sla';
import { canonicalSnapshot, type ArchivalSnapshot, type UnarchivedTenant } from './snapshot';

export interface TenantComplianceRow {
  id: string;
  slug: string;
  name: string;
  declared: boolean;
  applicable_regimes: number;
  overdue: number | null; // null si les échéances n'ont pu être calculées
  due_soon: number | null;
  deadlines_available: boolean;
  // Posture d'archivage : état de la DERNIÈRE émission (null si jamais émis).
  last_issued_at: string | null;
  last_signed: boolean | null;
  last_timestamped: boolean | null;
  last_archived: boolean | null;
}

export interface PlatformComplianceOverview {
  generated_at: string;
  tenants: TenantComplianceRow[];
  totals: {
    tenants: number;
    declared: number;
    overdue: number;
    due_soon: number;
    issued: number; // tenants ayant émis ≥ 1 relevé
    archived: number; // tenants dont la dernière émission est archivée (coffre WORM)
  };
}

const MAX_TENANTS = 200; // borne le fan-out de la vue plateforme
const ISSUE_ALL_LOCK = 'platform-compliance-issue-all'; // verrou de leadership
const EMPTY_TOTALS = { candidates: 0, issued: 0, archived: 0, failed: 0 };
const SNAPSHOT_SIGNING_KEY_ENV = 'COMPLIANCE_SIGNING_KEY'; // même clé de sceau (OpenBao)
const SNAPSHOT_JSON_CONTENT_TYPE = 'application/json';
const SNAPSHOT_TSR_CONTENT_TYPE = 'application/timestamp-reply';
const DATE_ONLY_LEN = 10; // longueur de 'AAAA-MM-JJ' dans un ISO-8601
const RECENT_EXPORTS = 100; // borne l'historique des exports

// Fiche d'instructions auditeur embarquée dans le bundle (VERIFY.md). Statique et
// déterministe : décrit les 4 étapes de vérification et ce que chacune prouve, pour
// qu'un auditeur sache quoi lancer sans consulter le dépôt. Les scripts cités sont
// sous vigie/scripts/ (fournis séparément ou via le dépôt public).
const VERIFY_GUIDE = `# Vérification de ce bundle d'audit (hors ligne, sans Vigie)

Ce tar.gz est auto-suffisant : tout se vérifie avec openssl et des outils POSIX.
Remplacez <clé> par la clé de sceau HMAC (COMPLIANCE_SIGNING_KEY) et <ca.pem> par
la CA de l'autorité d'horodatage (TSA), si vous les détenez.

1. Intégrité du transport (aucune altération depuis l'export) :
   sha256sum -c MANIFEST.sha256
   -> prouve que chaque fichier du bundle correspond à son empreinte.

2. Relevés scellés + instantané de posture :
   verify-archive-batch.sh . --keyring <trousseau>   (ou --key <clé>)
   -> prouve que chaque relevé (releve.pdf) correspond à son reçu scellé.
   Chaque reçu/index porte un key_id : avec --keyring (lignes « key_id:clé »), la
   bonne clé est choisie par empreinte, même après rotation.

3. Une ancre de la tête du registre (si vous avez head.json + le jeton) :
   verify-anchor.sh head.json --key <clé> --ca <ca.pem>
   -> prouve le sceau HMAC de la tête et son horodatage RFC 3161.
   Après rotation de clé : head.json porte un key_id ; fournissez un trousseau
   (lignes « key_id:clé ») avec --keyring <fichier> au lieu de --key, la bonne
   clé est choisie par empreinte.

4. Couverture temporelle des ancrages :
   verify-anchor-coverage.sh anchors.json --max-gap-hours 48 --strict
   -> prouve qu'il y a eu des ancrages réguliers et récents (pas de trou > 48 h).

INDEX.json porte le catalogue scellé de l'export ; MANIFEST.json les empreintes
par fichier. Les scripts sont dans vigie/scripts/ du dépôt
https://github.com/optimiumnexusllc/SENTINEL-AGENTIC-SOC .
`;

export interface TenantIssueResult {
  tenant: string;
  slug: string;
  skipped: boolean; // déjà archivé -> non ré-émis
  issued: boolean;
  archived: boolean;
  error: string | null; // dégradation honnête par tenant
}

export interface SealedSnapshot {
  snapshot: ArchivalSnapshot;
  algorithm: string;
  digest: string;
  seal: string | null;
  key_id: string | null; // empreinte de la clé de sceau (versionnage)
  signed: boolean;
  timestamped: boolean; // jeton RFC 3161 obtenu
  archived: boolean; // poussé au coffre WORM
}

export interface ExportLogHeadSeal {
  head_hash: string | null;
  count: number;
  last_id: string | null;
  algorithm: string;
  signed: boolean;
  seal: string | null; // HMAC de la tête (null sans clé)
  key_id: string | null; // empreinte de la clé de sceau (versionne le sceau ; null sans clé)
  timestamped: boolean;
  timestamp_token: string | null; // jeton RFC 3161 (base64, null si TSA absente)
  at: string;
}

export interface AnchorResult extends ExportLogHeadSeal {
  archived: boolean; // true si la tête a bien été écrite dans le coffre WORM
  key: string | null; // clé de l'objet archivé (null si non archivé)
}

export interface IssueAllReport {
  ran: boolean; // false si une autre réplique détient déjà le leadership
  leader: string | null; // identité de la réplique qui a exécuté
  generated_at: string;
  results: TenantIssueResult[];
  totals: { candidates: number; issued: number; archived: number; failed: number };
}

/**
 * Vue plateforme (supervision du parc) : agrège, par tenant, le profil déclaré,
 * le nombre de régimes applicables (matrice) et les échéances en retard / bientôt
 * dues. Opération PLATEFORME : itère les tenants par id (même modèle de confiance
 * que le provisioning). La matrice est locale (fiable) ; les échéances dépendent
 * de regtimer et DÉGRADENT par tenant (deadlines_available=false) sans faire
 * échouer toute la vue — l'indisponibilité est signalée, jamais masquée.
 */
@Injectable()
export class PlatformService {
  private readonly log = new Logger(PlatformService.name);

  constructor(
    private readonly tenants: TenantsService,
    private readonly compliance: ComplianceService,
    private readonly incidents: IncidentsService,
    private readonly cluster: ClusterService,
    private readonly db: DbService,
  ) {}

  /**
   * Instantané PROBANT de la posture d'archivage du parc, à un instant T :
   * métriques agrégées (via parc_archival_metrics) + liste des tenants dont le
   * dernier relevé n'est pas archivé, le tout SCELLÉ (empreinte sha256 + HMAC,
   * mêmes primitives que le relevé). Fournit à un auditeur une preuve datée et
   * infalsifiable de l'état d'archivage. Dégrade honnêtement : sceau null si
   * aucune clé configurée.
   */
  async archivalSnapshot(): Promise<SealedSnapshot> {
    const m = await this.db.parcMetrics();
    const all = (await this.tenants.list()).slice(0, MAX_TENANTS);
    const assessed = await Promise.all(all.map((t) => this.archivalOf(t.id, t.slug)));
    const unarchived = assessed.filter((t): t is UnarchivedTenant => t !== null);
    const snapshot: ArchivalSnapshot = {
      generated_at: new Date().toISOString(),
      metrics: {
        tenants: m.tenants,
        issued: m.issued,
        archived: m.archived,
        unarchived: m.unarchived,
        never_issued: m.neverIssued,
        issuances: m.issuances,
        last_at: m.lastAt === null ? null : m.lastAt.toISOString(),
      },
      unarchived_tenants: unarchived,
    };
    const canonical = canonicalSnapshot(snapshot);
    const digest = contentDigest(canonical);
    const snapKey = process.env[SNAPSHOT_SIGNING_KEY_ENV];
    const seal = sealDigest(digest, snapKey);
    const sealed: SealedSnapshot = {
      snapshot,
      algorithm: 'sha256 + hmac-sha256',
      digest,
      seal,
      key_id: keyFingerprint(snapKey),
      signed: seal !== null,
      timestamped: false,
      archived: false,
    };
    // Horodatage RFC 3161 de l'empreinte (même primitive que le relevé).
    const tsr = await this.compliance.timestampDigest(digest);
    sealed.timestamped = tsr !== null;
    // Archivage WORM de l'instantané scellé + son jeton (même client S3).
    sealed.archived = await this.archiveSnapshot(digest, sealed, tsr);
    return sealed;
  }

  /**
   * Pousse l'instantané scellé (JSON auto-porteur) et son jeton d'horodatage vers
   * le coffre WORM. false si non configuré (non tenté) ; false + erreur
   * journalisée en cas d'échec — jamais d'archivage feint (CLAUDE.md §4).
   */
  private async archiveSnapshot(digest: string, sealed: SealedSnapshot, tsr: Buffer | null): Promise<boolean> {
    const cfg = archiveConfigFromEnv(process.env);
    if (!cfg) return false;
    const base = `snapshots/${digest}`;
    const body = Buffer.from(
      JSON.stringify({
        algorithm: sealed.algorithm,
        digest: sealed.digest,
        seal: sealed.seal,
        key_id: sealed.key_id,
        signed: sealed.signed,
        snapshot: sealed.snapshot,
      }),
    );
    const puts = await Promise.all([
      archivePut(cfg, `${base}/snapshot.json`, body, SNAPSHOT_JSON_CONTENT_TYPE),
      ...(tsr ? [archivePut(cfg, `${base}/snapshot.tsr`, tsr, SNAPSHOT_TSR_CONTENT_TYPE)] : []),
    ]);
    const ok = puts.every((p) => p);
    if (!ok) this.log.error('archivage de l’instantané de posture incomplet (coffre configuré mais PUT en échec)');
    return ok;
  }

  /**
   * EXPORT du coffre : empaquette, pour un auditeur, les relevés scellés de
   * chaque tenant (releve.pdf + receipt.json) et l'instantané de posture du parc
   * (snapshot.json), en une archive tar.gz prête à passer au runner de
   * vérification en lot (verify-archive-batch.sh). Déterministe (tenants triés).
   */
  async archiveExport(actor: string): Promise<{ gz: Buffer; filename: string }> {
    const all = (await this.tenants.list()).slice(0, MAX_TENANTS);
    const sorted = [...all].sort((a, b) => a.slug.localeCompare(b.slug));
    const perTenant = await Promise.all(sorted.map((t) => this.exportEntriesFor(t.id, t.slug)));
    const sealed = await this.archivalSnapshot();
    const snapshotJson = Buffer.from(
      JSON.stringify({
        algorithm: sealed.algorithm,
        digest: sealed.digest,
        seal: sealed.seal,
        key_id: sealed.key_id,
        signed: sealed.signed,
        snapshot: sealed.snapshot,
      }),
    );
    // Historique des ancrages de la tête : l'auditeur vérifie la COUVERTURE
    // temporelle (verify-anchor-coverage.sh) à partir de ce fichier, inclus dans
    // le même bundle et couvert par le MANIFEST d'intégrité ci-dessous.
    const anchorsJson = Buffer.from(JSON.stringify(await this.db.anchorHistory(RECENT_EXPORTS)));
    const contentEntries: TarEntry[] = [
      ...perTenant.flat(),
      { name: `snapshots/${sealed.digest}/snapshot.json`, content: snapshotJson },
      { name: 'anchors.json', content: anchorsJson },
      { name: 'VERIFY.md', content: Buffer.from(VERIFY_GUIDE) },
    ];
    // Manifeste d'intégrité du transport (empreintes par fichier + sceau),
    // ajouté AUX entrées de contenu : un auditeur fait `sha256sum -c` AVANT la
    // vérification cryptographique (défense en profondeur).
    const generatedAt = new Date().toISOString();
    const key = process.env[SNAPSHOT_SIGNING_KEY_ENV];
    const { manifestJson, sha256sums } = buildManifest(contentEntries, key, generatedAt);
    // Index scellé : catalogue de l'export (manifest_digest = sha256 de MANIFEST.json).
    const manifestDigest = createHash('sha256').update(manifestJson).digest('hex');
    const { indexJson, indexDigest } = buildIndex(
      { generatedAt, tenants: sorted.map((t) => t.slug), reports: sorted.length, hasSnapshot: true, snapshotDigest: sealed.digest, manifestDigest },
      key,
    );
    const entries: TarEntry[] = [
      ...contentEntries,
      { name: 'MANIFEST.json', content: manifestJson },
      { name: 'MANIFEST.sha256', content: sha256sums },
      { name: 'INDEX.json', content: indexJson },
    ];
    const gz = gzipSync(buildTar(entries));
    // Piste d'audit : enregistre l'export au journal append-only.
    await this.db.recordExport(actor, indexDigest, sorted.length, manifestDigest);
    const stamp = generatedAt.slice(0, DATE_ONLY_LEN);
    return { gz, filename: `vigie-archive-export-${stamp}.tar.gz` };
  }

  /** Historique des exports produits (piste d'audit, plus récents d'abord). */
  exportHistory(): Promise<ExportLogRow[]> {
    return this.db.exportHistory(RECENT_EXPORTS);
  }

  /** Vérifie l'intégrité du registre chaîné des exports (altération/insertion). */
  async verifyExportLog(): Promise<ChainVerifyResult> {
    return verifyChain(await this.db.exportChain());
  }

  /**
   * TÊTE DE CHAÎNE scellée et horodatée : le dernier entry_hash du registre,
   * scellé (HMAC) et horodaté (RFC 3161). Un auditeur l'ancre périodiquement
   * auprès d'un tiers de confiance : même une ré-écriture complète et cohérente
   * du journal est alors détectable (la tête passée est attestée par la TSA).
   * Dégradation honnête : seal/token null si clé/TSA absentes.
   */
  async exportLogHead(): Promise<ExportLogHeadSeal> {
    const head = await this.db.exportLogHead();
    if (head.head_hash === null) {
      return { head_hash: null, count: 0, last_id: null, algorithm: 'sha256 + hmac-sha256', signed: false, seal: null, key_id: null, timestamped: false, timestamp_token: null, at: new Date().toISOString() };
    }
    const key = process.env[SNAPSHOT_SIGNING_KEY_ENV];
    const seal = sealDigest(head.head_hash, key);
    const tsr = await this.compliance.timestampDigest(head.head_hash);
    return {
      head_hash: head.head_hash,
      count: head.count,
      last_id: head.last_id,
      algorithm: 'sha256 + hmac-sha256',
      signed: seal !== null,
      seal,
      key_id: keyFingerprint(key), // versionne le sceau : l'auditeur retrouve la clé par empreinte
      timestamped: tsr !== null,
      timestamp_token: tsr === null ? null : tsr.toString('base64'),
      at: new Date().toISOString(),
    };
  }

  /**
   * ANCRAGE de la tête de chaîne : scelle + horodate la tête (comme exportLogHead)
   * PUIS l'archive dans le coffre WORM sous anchors/<head_hash>/. C'est ce qui
   * rend la garantie anti-réécriture effective : une tête passée, archivée en WORM
   * (immuable), reste opposable même si tout le journal est ré-écrit de façon
   * cohérente. Dégradation honnête : archived=false si le coffre n'est pas
   * configuré ou si un PUT échoue (jamais un faux succès). À planifier (CronJob).
   */
  async anchorHead(): Promise<AnchorResult> {
    const head = await this.exportLogHead();
    if (head.head_hash === null) return { ...head, archived: false, key: null };
    const res = await this.archiveHead(head);
    // Trace l'événement d'ancrage (abouti ou non) dans l'historique append-only.
    await this.db.recordAnchor({
      head_hash: head.head_hash,
      archived: res.ok,
      object_key: res.key,
      signed: head.signed,
      timestamped: head.timestamped,
    });
    return { ...head, archived: res.ok, key: res.key };
  }

  /** Historique des ancrages (plus récents d'abord). */
  anchorHistory(): Promise<AnchorLogRow[]> {
    return this.db.anchorHistory(RECENT_EXPORTS);
  }

  /**
   * SANTÉ OPÉRATIONNELLE (capstone, lecture seule) : agrège les trois fronts de
   * supervision — fraîcheur d'ancrage, péremption CTI, dépassements SLA du parc —
   * en un verdict unique pour l'exploitant. Comptes agrégés, aucune donnée tenant.
   */
  async platformHealth(): Promise<HealthReport> {
    const [lastAnchor, cti, sla, incidents] = await Promise.all([
      this.db.lastAnchorSuccess(),
      this.db.ctiFreshnessSummary(CTI_STALE_THRESHOLD_SECONDS),
      this.db.parcSlaMetrics(SLA_DUE_SOON_SECONDS),
      this.db.parcIncidentSlaMetrics(ACK_DUE_SOON_SECONDS),
    ]);
    return buildPlatformHealth({
      lastAnchorAt: lastAnchor === null ? null : lastAnchor.toISOString(),
      cti,
      sla,
      incidents,
      nowMs: Date.now(),
    });
  }

  /**
   * POSTURE DE CONFORMITÉ (lecture seule, sans effet de bord) : agrège en une
   * vue décisionnelle l'intégrité du registre chaîné, le scellement/horodatage
   * de la tête et la fraîcheur du dernier ancrage WORM → un verdict unique
   * (ok / degraded / broken) et des constats explicites. Pour un RSSI/auditeur.
   */
  async compliancePosture(): Promise<PostureReport> {
    const [chain, head, lastAnchor] = await Promise.all([
      this.verifyExportLog(),
      this.exportLogHead(),
      this.db.lastAnchorSuccess(),
    ]);
    return buildPosture({
      chain,
      head: {
        head_hash: head.head_hash,
        count: head.count,
        signed: head.signed,
        key_id: head.key_id,
        timestamped: head.timestamped,
      },
      lastAnchorAt: lastAnchor === null ? null : lastAnchor.toISOString(),
      nowMs: Date.now(),
    });
  }

  private async archiveHead(head: ExportLogHeadSeal): Promise<{ ok: boolean; key: string | null }> {
    const cfg = archiveConfigFromEnv(process.env);
    if (!cfg) return { ok: false, key: null };
    const base = `anchors/${head.head_hash}`;
    const body = Buffer.from(JSON.stringify(head));
    const tsr = head.timestamp_token === null ? null : Buffer.from(head.timestamp_token, 'base64');
    const puts = await Promise.all([
      archivePut(cfg, `${base}/head.json`, body, SNAPSHOT_JSON_CONTENT_TYPE),
      ...(tsr === null ? [] : [archivePut(cfg, `${base}/head.tsr`, tsr, SNAPSHOT_TSR_CONTENT_TYPE)]),
    ]);
    const ok = puts.every((p) => p);
    if (!ok) this.log.error('ancrage de la tête incomplet (coffre configuré mais PUT en échec)');
    return { ok, key: ok ? `${base}/head.json` : null };
  }

  /**
   * APERÇU LÉGER : l'index scellé de l'export SANS générer toute l'archive —
   * catalogue (tenants, nombre de relevés, présence du snapshot, empreinte du
   * snapshot), scellé. `manifest_digest` est null (l'archive n'est pas construite).
   * Permet de cataloguer un export sans le produire ni le télécharger.
   */
  async archiveIndex(): Promise<Record<string, unknown>> {
    const all = (await this.tenants.list()).slice(0, MAX_TENANTS);
    const sorted = [...all].sort((a, b) => a.slug.localeCompare(b.slug));
    const sealed = await this.archivalSnapshot();
    const { indexJson } = buildIndex(
      {
        generatedAt: new Date().toISOString(),
        tenants: sorted.map((t) => t.slug),
        reports: sorted.length,
        hasSnapshot: true,
        snapshotDigest: sealed.digest,
        manifestDigest: null,
      },
      process.env[SNAPSHOT_SIGNING_KEY_ENV],
    );
    return JSON.parse(indexJson.toString()) as Record<string, unknown>;
  }

  // Entrées tar d'un tenant : son relevé scellé (PDF) + le reçu (empreinte/sceau).
  private async exportEntriesFor(id: string, slug: string): Promise<TarEntry[]> {
    const { pdf, seal } = await this.compliance.report(id);
    const receipt = Buffer.from(
      JSON.stringify({ tenant: id, algorithm: seal.algorithm, digest: seal.digest, seal: seal.seal, key_id: seal.key_id, signed: seal.signed }),
    );
    return [
      { name: `reports/${slug}/releve.pdf`, content: pdf },
      { name: `reports/${slug}/receipt.json`, content: receipt },
    ];
  }

  // Renvoie la ligne tenant si son dernier relevé n'est PAS archivé, sinon null.
  private async archivalOf(id: string, slug: string): Promise<UnarchivedTenant | null> {
    const last = await this.compliance.lastIssuance(id);
    if (last === null || last.archived) return null;
    return { id, slug, last_issued_at: last.at, last_signed: last.signed, last_timestamped: last.timestamped };
  }

  /**
   * ÉMISSION GROUPÉE sous LEADERSHIP : ré-émet (et archive) le relevé de chaque
   * tenant dont la dernière émission n'est pas archivée (ou jamais émise). Garde
   * de cluster : enveloppé dans withLeadership — une seule réplique l'exécute à
   * la fois en actif/actif (ran=false ailleurs, pas de double émission). Chaque
   * tenant dégrade indépendamment : une erreur est consignée, le balayage continue.
   */
  async issueAll(actor: string): Promise<IssueAllReport> {
    const status = await this.cluster.status();
    const lease = await this.cluster.withLeadership(ISSUE_ALL_LOCK, async () => {
      const all = (await this.tenants.list()).slice(0, MAX_TENANTS);
      return Promise.all(all.map((t) => this.issueOne(t.id, t.slug, actor)));
    });
    if (!lease.ran) {
      return { ran: false, leader: null, generated_at: new Date().toISOString(), results: [], totals: EMPTY_TOTALS };
    }
    const results = lease.result ?? [];
    const issued = results.filter((r) => r.issued);
    return {
      ran: true,
      leader: status.instance,
      generated_at: new Date().toISOString(),
      results,
      totals: {
        candidates: results.filter((r) => !r.skipped).length,
        issued: issued.length,
        archived: issued.filter((r) => r.archived).length,
        failed: results.filter((r) => r.error !== null).length,
      },
    };
  }

  private async issueOne(id: string, slug: string, actor: string): Promise<TenantIssueResult> {
    const last = await this.compliance.lastIssuance(id);
    if (last?.archived === true) {
      return { tenant: id, slug, skipped: true, issued: false, archived: true, error: null };
    }
    try {
      const receipt = await this.compliance.issue(id, actor);
      return { tenant: id, slug, skipped: false, issued: true, archived: receipt.archived, error: null };
    } catch (e: unknown) {
      const error = e instanceof Error ? e.message : 'erreur inconnue';
      return { tenant: id, slug, skipped: false, issued: false, archived: false, error };
    }
  }

  async complianceOverview(): Promise<PlatformComplianceOverview> {
    const all = (await this.tenants.list()).slice(0, MAX_TENANTS);
    const rows = await Promise.all(all.map((t) => this.rowFor(t.id, t.slug, t.name)));
    const totals = {
      tenants: rows.length,
      declared: rows.filter((r) => r.declared).length,
      overdue: rows.reduce((acc, r) => acc + (r.overdue ?? 0), 0),
      due_soon: rows.reduce((acc, r) => acc + (r.due_soon ?? 0), 0),
      issued: rows.filter((r) => r.last_issued_at !== null).length,
      archived: rows.filter((r) => r.last_archived === true).length,
    };
    return { generated_at: new Date().toISOString(), tenants: rows, totals };
  }

  private async rowFor(id: string, slug: string, name: string): Promise<TenantComplianceRow> {
    const matrix = await this.compliance.matrix(id);
    const applicable = matrix.regimes.filter((r) => r.applicable).length;
    const deadlines = await this.deadlineCounts(id);
    const last = await this.compliance.lastIssuance(id);
    return {
      id,
      slug,
      name,
      declared: matrix.declared,
      applicable_regimes: applicable,
      overdue: deadlines.overdue,
      due_soon: deadlines.due_soon,
      deadlines_available: deadlines.available,
      last_issued_at: last ? last.at : null,
      last_signed: last ? last.signed : null,
      last_timestamped: last ? last.timestamped : null,
      last_archived: last ? last.archived : null,
    };
  }

  private async deadlineCounts(tenant: string): Promise<{ overdue: number | null; due_soon: number | null; available: boolean }> {
    try {
      const { pending } = await this.incidents.openDeadlines(tenant);
      return {
        overdue: pending.filter((p) => p.state === 'overdue').length,
        due_soon: pending.filter((p) => p.state === 'due_soon').length,
        available: true,
      };
    } catch {
      return { overdue: null, due_soon: null, available: false }; // regtimer indisponible pour ce tenant
    }
  }
}
