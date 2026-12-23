// Manifeste d'export signé — défense en profondeur de l'archive. Avant la
// vérification cryptographique par archive (sceaux, horodatage), un auditeur
// contrôle l'INTÉGRITÉ DU TRANSPORT : aucun fichier altéré ni manquant.
//   - MANIFEST.json  : liste {chemin, sha256 du fichier, octets} + sceau HMAC ;
//   - MANIFEST.sha256: format `sha256sum` (vérifiable par `sha256sum -c`).
import { createHash, createHmac } from 'node:crypto';
import type { TarEntry } from './tar';

const ALGO = 'sha256 + hmac-sha256';

export interface ManifestFile {
  path: string;
  sha256: string;
  bytes: number;
}

function sha256hex(b: Buffer): string {
  return createHash('sha256').update(b).digest('hex');
}

/**
 * Construit MANIFEST.json (empreintes par fichier + sceau de l'ensemble) et
 * MANIFEST.sha256 (format sha256sum), à partir des entrées de contenu. Le sceau
 * couvre l'empreinte du manifeste canonique ; null si aucune clé (dégradation
 * honnête). Les fichiers sont triés par chemin -> manifeste déterministe.
 */
export function buildManifest(
  entries: TarEntry[],
  key: string | undefined,
  generatedAt: string,
): { manifestJson: Buffer; sha256sums: Buffer } {
  const files: ManifestFile[] = entries
    .map((e) => ({ path: e.name, sha256: sha256hex(e.content), bytes: e.content.length }))
    .sort((a, b) => a.path.localeCompare(b.path));

  const canonical = JSON.stringify({ algorithm: ALGO, generated_at: generatedAt, files });
  const manifestDigest = sha256hex(Buffer.from(canonical, 'utf8'));
  const seal = key === undefined || key === '' ? null : createHmac('sha256', key).update(manifestDigest, 'utf8').digest('hex');

  const manifestJson = Buffer.from(
    JSON.stringify({
      algorithm: ALGO,
      generated_at: generatedAt,
      files,
      manifest_digest: manifestDigest,
      seal,
      signed: seal !== null,
    }),
  );
  // Deux espaces entre l'empreinte et le chemin : format attendu par `sha256sum -c`.
  const sha256sums = Buffer.from(`${files.map((f) => `${f.sha256}  ${f.path}`).join('\n')}\n`, 'utf8');
  return { manifestJson, sha256sums };
}
