// Index d'export signé — catalogue d'un export du coffre, SCELLÉ, pour qu'un
// auditeur ou un système d'archivage reconnaisse le contenu SANS ouvrir toute
// l'archive : nombre de relevés, tenants inclus, présence du snapshot, période,
// empreinte du snapshot et du manifeste. Primitive PURE (empreinte + HMAC).
import { createHash, createHmac } from 'node:crypto';
import { keyFingerprint } from '../compliance/seal';

const ALGO = 'sha256 + hmac-sha256';

export interface ExportIndexInput {
  generatedAt: string;
  tenants: string[]; // slugs des tenants inclus
  reports: number; // nombre de relevés
  hasSnapshot: boolean;
  snapshotDigest: string; // empreinte de l'instantané de posture
  manifestDigest: string | null; // sha256 de MANIFEST.json (null en mode aperçu léger)
}

function sha256hex(s: string): string {
  return createHash('sha256').update(s, 'utf8').digest('hex');
}

/**
 * Construit INDEX.json (catalogue scellé). Le sceau couvre l'empreinte du
 * catalogue canonique (clés ordonnées, tenants triés) ; null sans clé
 * (dégradation honnête). `manifest_digest` est renseigné dans l'archive et null
 * pour l'aperçu léger servi sans générer toute l'archive.
 */
export function buildIndex(input: ExportIndexInput, key: string | undefined): { indexJson: Buffer; indexDigest: string; seal: string | null } {
  const tenants = [...input.tenants].sort((a, b) => a.localeCompare(b));
  const canonical = JSON.stringify({
    algorithm: ALGO,
    generated_at: input.generatedAt,
    reports: input.reports,
    tenants,
    has_snapshot: input.hasSnapshot,
    snapshot_digest: input.snapshotDigest,
    manifest_digest: input.manifestDigest,
  });
  const indexDigest = sha256hex(canonical);
  const seal = key === undefined || key === '' ? null : createHmac('sha256', key).update(indexDigest, 'utf8').digest('hex');
  const indexJson = Buffer.from(
    JSON.stringify({
      algorithm: ALGO,
      generated_at: input.generatedAt,
      reports: input.reports,
      tenants,
      has_snapshot: input.hasSnapshot,
      snapshot_digest: input.snapshotDigest,
      manifest_digest: input.manifestDigest,
      index_digest: indexDigest,
      seal,
      key_id: keyFingerprint(key), // versionne le sceau de l'index (rotation)
      signed: seal !== null,
    }),
  );
  return { indexJson, indexDigest, seal };
}
