import { Injectable } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { AdminService, type TenantProfile } from '../admin/admin.service';
import { DbService } from '../db/db.service';
import { REGIMES, type Regime, type RegimeTrigger } from './regimes';
import { buildPdf, type PdfBlock } from './pdf';
import { buildSeal, contentDigest, canonicalContent, type Seal } from './seal';
import { timestampQuery } from './tsa';

const SIGNING_KEY_ENV = 'COMPLIANCE_SIGNING_KEY'; // clé de sceau (OpenBao en prod)
const TSA_URL_ENV = 'COMPLIANCE_TSA_URL'; // URL de l'Autorité d'Horodatage (OpenBao)
const TSA_TIMEOUT_MS = 10_000;

export interface SignedReport {
  pdf: Buffer;
  seal: Seal;
}

export interface IssuanceReceipt {
  id: string;
  actor: string;
  digest: string;
  signed: boolean;
  timestamped: boolean;
  at: string;
}

const RECENT_ISSUANCES = 100;

export interface RegimeStatus extends Regime {
  applicable: boolean;
}

export interface ComplianceMatrix {
  declared: boolean;
  profile: { is_manufacturer: boolean; is_essential_entity: boolean; is_financial_entity: boolean };
  regimes: RegimeStatus[];
}

/**
 * Matrice de conformité in-produit : dérive, pour le tenant courant et son
 * PROFIL DÉCLARÉ, les régimes applicables et leurs échéances citées. Aucune
 * échéance n'est inventée (données de `regimes.ts`, source EUR-Lex). Sans
 * déclaration, les régimes de profil ne sont PAS présentés comme applicables.
 */
@Injectable()
export class ComplianceService {
  constructor(
    private readonly admin: AdminService,
    private readonly db: DbService,
  ) {}

  async matrix(tenant: string): Promise<ComplianceMatrix> {
    const profile = await this.admin.getProfile(tenant);
    return {
      declared: profile.declared,
      profile: {
        is_manufacturer: profile.is_manufacturer,
        is_essential_entity: profile.is_essential_entity,
        is_financial_entity: profile.is_financial_entity,
      },
      regimes: REGIMES.map((r) => ({ ...r, applicable: isApplicable(r.trigger, profile) })),
    };
  }

  /**
   * ÉMET un relevé : calcule le sceau, obtient (si possible) le jeton RFC 3161,
   * et enregistre une trace APPEND-ONLY dans le registre d'émissions (preuve
   * qu'un relevé donné a été émis, par qui, avec quelle empreinte et quand).
   */
  async issue(tenant: string, actor: string): Promise<IssuanceReceipt> {
    const seal = await this.seal(tenant);
    const timestamped = (await this.timestampToken(tenant)) !== null;
    return this.db.withTenant(tenant, async (c: PoolClient) => {
      const r = await c.query<{ id: string; at: string }>(
        `INSERT INTO report_issuance (tenant_id, actor, digest, signed, timestamped)
         VALUES (app_tenant(), $1, $2, $3, $4) RETURNING id, at`,
        [actor, seal.digest, seal.signed, timestamped],
      );
      return { id: r.rows[0].id, actor, digest: seal.digest, signed: seal.signed, timestamped, at: r.rows[0].at };
    });
  }

  /** Historique des relevés émis pour le tenant (append-only, plus récents d'abord). */
  issuances(tenant: string): Promise<IssuanceReceipt[]> {
    return this.db.withTenantRead(tenant, async (c: PoolClient) => {
      const r = await c.query<IssuanceReceipt>(
        `SELECT id::text, actor, digest, signed, timestamped, at
         FROM report_issuance ORDER BY at DESC LIMIT $1`,
        [RECENT_ISSUANCES],
      );
      return r.rows;
    });
  }

  /** Sceau du relevé courant (empreinte + HMAC), pour vérification par un auditeur. */
  async seal(tenant: string): Promise<Seal> {
    return buildSeal(await this.matrix(tenant), tenant, process.env[SIGNING_KEY_ENV]);
  }

  /** Requête d'horodatage RFC 3161 (DER) pour l'empreinte du relevé courant. */
  async timestampQuery(tenant: string): Promise<Buffer> {
    const digest = contentDigest(canonicalContent(await this.matrix(tenant), tenant));
    return timestampQuery(digest);
  }

  /**
   * Soumet la requête d'horodatage à la TSA configurée et renvoie le jeton
   * RFC 3161 (TimeStampResp, DER). Dégradation HONNÊTE : null si aucune TSA n'est
   * configurée ou si elle est injoignable (le contrôleur renvoie alors 503, pas
   * un jeton inventé).
   */
  async timestampToken(tenant: string): Promise<Buffer | null> {
    const url = process.env[TSA_URL_ENV];
    if (!url) return null;
    const tsq = await this.timestampQuery(tenant);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TSA_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/timestamp-query', Accept: 'application/timestamp-reply' },
        body: new Uint8Array(tsq),
        signal: controller.signal,
      });
      if (!res.ok) return null;
      return Buffer.from(await res.arrayBuffer());
    } catch {
      return null; // TSA injoignable / délai dépassé
    } finally {
      clearTimeout(timer);
    }
  }

  /** Relevé de conformité du tenant en PDF scellé (données de la matrice). */
  async report(tenant: string): Promise<SignedReport> {
    const m = await this.matrix(tenant);
    const seal = buildSeal(m, tenant, process.env[SIGNING_KEY_ENV]);
    const applicable = m.regimes.filter((r) => r.applicable);
    const header: PdfBlock[] = [
      { kind: 'h1', text: 'Releve de conformite - Vigie' },
      { kind: 'p', text: `Tenant (claim) : ${tenant}` },
      { kind: 'p', text: `Genere le : ${new Date().toISOString()}` },
      {
        kind: 'p',
        text: `Profil declare : ${m.declared ? 'oui' : 'non'} | fabricant=${m.profile.is_manufacturer} | entite essentielle=${m.profile.is_essential_entity} | entite financiere=${m.profile.is_financial_entity}`,
      },
      { kind: 'h2', text: `Regimes applicables (${applicable.length})` },
    ];
    const regimeBlocks: PdfBlock[] = applicable.flatMap((r) => [
      { kind: 'p', text: `- ${r.framework} ${r.article} : ${r.title}` },
      { kind: 'p', text: `  Base : ${r.basis}` },
      { kind: 'p', text: `  Echeances : ${r.deadlines.map((d) => `${d.label} (${d.within})`).join(' ; ')}` },
      { kind: 'p', text: `  Source : ${r.url}` },
    ]);
    const footer: PdfBlock[] = [
      { kind: 'spacer' },
      { kind: 'h2', text: 'Scellement' },
      { kind: 'p', text: `Empreinte (sha256) : ${seal.digest}` },
      { kind: 'p', text: seal.signed ? `Sceau (hmac-sha256) : ${seal.seal}` : 'Sceau : non scelle (aucune cle configuree)' },
      { kind: 'spacer' },
      {
        kind: 'p',
        text: 'Matrice de tracabilite technique - ni certification ni avis juridique. Le declenchement depend du profil declare du tenant. Textes cites depuis EUR-Lex.',
      },
      { kind: 'p', text: 'OPTIMIUM NEXUS LLC - Vigie, edition enterprise.' },
    ];
    return { pdf: buildPdf({ blocks: [...header, ...regimeBlocks, ...footer] }), seal };
  }
}

// Sélecteur d'applicabilité par déclencheur (table de dispatch, pas de switch).
// RGPD (personal_data) : conditionnel au traitement de données personnelles ; un
// profil déclaré est présumé concerné (un SOC traite des données personnelles),
// le déclenchement effectif par incident restant porté par le fait `personal_data`.
const TRIGGER_SELECTS: Record<RegimeTrigger, (p: TenantProfile) => boolean> = {
  manufacturer: (p) => p.is_manufacturer,
  essential_entity: (p) => p.is_essential_entity,
  financial_entity: (p) => p.is_financial_entity,
  personal_data: () => true,
};

function isApplicable(trigger: RegimeTrigger, profile: TenantProfile): boolean {
  if (!profile.declared) return false; // rien n'est présumé applicable avant déclaration
  return TRIGGER_SELECTS[trigger](profile);
}
