// Encodeur tar (format USTAR) minimal, écrit from scratch — sans dépendance,
// cohérent avec pdf.ts / tsa.ts. Sert à empaqueter un export du coffre (relevés
// scellés + snapshots) en une archive que l'auditeur passe au runner en lot.
// Les noms d'entrée doivent tenir dans 100 octets (vrai pour nos chemins).

const BLOCK = 512;
const NAME_OFF = 0;
const NAME_LEN = 100;
const MODE_OFF = 100;
const UID_OFF = 108;
const GID_OFF = 116;
const SIZE_OFF = 124;
const SIZE_DIGITS = 11; // 11 chiffres octaux + NUL = 12 octets
const MTIME_OFF = 136;
const CHKSUM_OFF = 148;
const CHKSUM_DIGITS = 6; // 6 chiffres octaux + NUL + espace = 8 octets
const TYPE_OFF = 156;
const MAGIC_OFF = 257;
const VERSION_OFF = 263;
const OCTAL = 8;
const BYTE_MAX = 256;

export interface TarEntry {
  name: string;
  content: Buffer;
}

// En-tête USTAR de 512 octets pour un fichier normal (typeflag '0').
function header(name: string, size: number): Buffer {
  const h = Buffer.alloc(BLOCK);
  h.write(name.slice(0, NAME_LEN), NAME_OFF, NAME_LEN, 'utf8');
  h.write('0000644\0', MODE_OFF); // mode rw-r--r--
  h.write('0000000\0', UID_OFF);
  h.write('0000000\0', GID_OFF);
  h.write(`${size.toString(OCTAL).padStart(SIZE_DIGITS, '0')}\0`, SIZE_OFF);
  h.write('00000000000\0', MTIME_OFF); // mtime fixe (0) -> archive déterministe
  h.write('        ', CHKSUM_OFF); // 8 espaces (placeholder du checksum)
  h.write('0', TYPE_OFF); // fichier normal
  h.write('ustar\0', MAGIC_OFF);
  h.write('00', VERSION_OFF);
  // Checksum = somme des 512 octets, le champ checksum compté comme des espaces.
  const sum = Array.from(h).reduce((a, b) => (a + b) % (BYTE_MAX * BLOCK), 0);
  h.write(`${sum.toString(OCTAL).padStart(CHKSUM_DIGITS, '0')}\0 `, CHKSUM_OFF);
  return h;
}

// Remplissage à un multiple de 512 octets.
function pad(content: Buffer): Buffer {
  const rem = content.length % BLOCK;
  return rem === 0 ? Buffer.alloc(0) : Buffer.alloc(BLOCK - rem);
}

/** Construit une archive tar (USTAR) à partir d'entrées {name, content}. */
export function buildTar(entries: TarEntry[]): Buffer {
  const parts = entries.flatMap((e) => [header(e.name, e.content.length), e.content, pad(e.content)]);
  // Fin d'archive : deux blocs nuls.
  parts.push(Buffer.alloc(BLOCK + BLOCK));
  return Buffer.concat(parts);
}
