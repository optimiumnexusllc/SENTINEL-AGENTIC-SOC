// Scellement probant du relevé de conformité, en primitives PURES.
//
// - empreinte : SHA-256 d'une représentation CANONIQUE du contenu (profil +
//   régimes applicables + échéances), déterministe et SANS horodatage, donc
//   recalculable par un auditeur à partir de la matrice.
// - sceau : HMAC-SHA256(empreinte) avec une clé de service (OpenBao en prod) ;
//   prouve que l'empreinte a été émise par CETTE instance Vigie. Honnête : c'est
//   un sceau à clé symétrique (intégrité + origine instance), pas une signature
//   à clé publique. Sans clé configurée, le relevé est « non scellé » (signalé).

import { createHash, createHmac } from 'node:crypto';
import type { ComplianceMatrix } from './compliance.service';
import { nis2MeasuresCoverage } from './nis2-measures';
import { doraMeasuresCoverage } from './dora-measures';
import { craMeasuresCoverage } from './cra-measures';
import { canonicalCoverage } from './measures-coverage';

/** Représentation canonique, stable et sans horodatage, du contenu scellé. Les couvertures
 * NIS2 (art. 21.2) et DORA (chap. II) y sont incluses : l'empreinte, le sceau HMAC et le jeton
 * RFC 3161 les couvrent, donc un auditeur les vérifie hors-ligne et toute altération casse le
 * sceau. */
export function canonicalContent(matrix: ComplianceMatrix, tenant: string): string {
  const regimes = matrix.regimes
    .filter((r) => r.applicable)
    .map((r) => `${r.id}|${r.framework} ${r.article}|${r.deadlines.map((d) => `${d.label}=${d.within}`).join(';')}`)
    .join('\n');
  return [
    `tenant=${tenant}`,
    `declared=${matrix.declared}`,
    `manufacturer=${matrix.profile.is_manufacturer}`,
    `essential=${matrix.profile.is_essential_entity}`,
    `financial=${matrix.profile.is_financial_entity}`,
    `regimes:\n${regimes}`,
    canonicalCoverage(nis2MeasuresCoverage()),
    canonicalCoverage(doraMeasuresCoverage()),
    canonicalCoverage(craMeasuresCoverage()),
  ].join('\n');
}

export function contentDigest(canonical: string): string {
  return createHash('sha256').update(canonical, 'utf8').digest('hex');
}

/** Sceau HMAC du digest, ou null si aucune clé n'est configurée. */
export function sealDigest(digest: string, key: string | undefined): string | null {
  if (!key) return null;
  return createHmac('sha256', key).update(digest, 'utf8').digest('hex');
}

// Longueur de l'empreinte de clé (hex) : 16 = 8 octets, assez pour distinguer des
// clés sans exposer la clé. L'empreinte EST publique (elle voyage avec le sceau).
const KEY_ID_LEN = 16;

/**
 * Empreinte publique et stable d'une clé de sceau : sha256(clé) tronqué. Sert de
 * `key_id` versionnant le sceau : après rotation, le key_id change tout seul, et un
 * auditeur retrouve la bonne clé dans son trousseau par empreinte — sans variable
 * d'environnement dédiée. Ne révèle pas la clé (pré-image SHA-256). null si pas de clé.
 */
export function keyFingerprint(key: string | undefined): string | null {
  if (!key) return null;
  return createHash('sha256').update(key, 'utf8').digest('hex').slice(0, KEY_ID_LEN);
}

export interface Seal {
  algorithm: string;
  digest: string; // sha256 hex du contenu canonique
  seal: string | null; // hmac-sha256 hex, ou null si non scellé
  key_id: string | null; // empreinte de la clé de sceau (versionnage ; null sans clé)
  signed: boolean;
}

export function buildSeal(matrix: ComplianceMatrix, tenant: string, key: string | undefined): Seal {
  const digest = contentDigest(canonicalContent(matrix, tenant));
  const seal = sealDigest(digest, key);
  return { algorithm: 'sha256 + hmac-sha256', digest, seal, key_id: keyFingerprint(key), signed: seal !== null };
}
