export interface SemVer {
  major: number;
  minor: number;
}

// Extrait major.minor d'une version Wazuh. Accepte "4.14.0", "v4.9", "Wazuh
// v4.14.1" (-> {4,14}) ; rejette "inconnu" (-> null). Testeur :
// https://regex101.com/?regex=%28%5Cd%2B%29%5C.%28%5Cd%2B%29
const VERSION_RE = /(\d+)\.(\d+)/;

export function parseVersion(raw: string | undefined): SemVer | null {
  if (!raw) return null;
  const m = VERSION_RE.exec(raw);
  if (!m) return null;
  return { major: Number(m[1]), minor: Number(m[2]) };
}

/** a < b ? (par major puis minor) */
export function isOlder(a: SemVer, b: SemVer): boolean {
  if (a.major !== b.major) return a.major < b.major;
  return a.minor < b.minor;
}
