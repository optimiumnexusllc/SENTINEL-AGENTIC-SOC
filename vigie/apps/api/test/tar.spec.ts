import { buildTar, type TarEntry } from '../src/platform/tar';

const BLOCK = 512;
const NAME_LEN = 100;
const SIZE_OFF = 124;
const SIZE_DIGITS = 11;
const OCTAL = 8;

interface ReadEntry {
  name: string;
  content: Buffer;
}

// Lecteur tar minimal (récursif, sans boucle ni regex) pour vérifier le round-trip.
function readEntries(buf: Buffer, off: number, acc: ReadEntry[]): ReadEntry[] {
  if (off + BLOCK > buf.length) return acc;
  const nameField = buf.subarray(off, off + NAME_LEN);
  const nul = nameField.indexOf(0);
  const name = nameField.toString('utf8', 0, nul < 0 ? NAME_LEN : nul);
  if (name === '') return acc; // bloc nul -> fin d'archive
  const size = parseInt(buf.toString('utf8', off + SIZE_OFF, off + SIZE_OFF + SIZE_DIGITS), OCTAL);
  const start = off + BLOCK;
  const content = buf.subarray(start, start + size);
  const padded = Math.ceil(size / BLOCK) * BLOCK;
  return readEntries(buf, start + padded, [...acc, { name, content }]);
}

describe('Encodeur tar (USTAR, from scratch)', () => {
  const entries: TarEntry[] = [
    { name: 'reports/alpha/releve.pdf', content: Buffer.from('%PDF-1.4 contenu relevé alpha') },
    { name: 'reports/alpha/receipt.json', content: Buffer.from('{"digest":"ab","seal":"cd"}') },
    { name: 'snapshots/ab12/snapshot.json', content: Buffer.from('{"digest":"ab12"}') },
  ];

  it('produit une archive dont les entrées se relisent à l’identique', () => {
    const tar = buildTar(entries);
    const read = readEntries(tar, 0, []);
    expect(read).toHaveLength(entries.length);
    read.forEach((r, i) => {
      expect(r.name).toBe(entries[i].name);
      expect(r.content.equals(entries[i].content)).toBe(true);
    });
  });

  it('aligne tout sur des blocs de 512 octets et termine par des blocs nuls', () => {
    const tar = buildTar(entries);
    expect(tar.length % BLOCK).toBe(0);
    const tail = tar.subarray(tar.length - BLOCK - BLOCK);
    expect(tail.every((b) => b === 0)).toBe(true); // deux blocs nuls finaux
  });

  it('écrit un checksum d’en-tête valide (relisible par un lecteur tar standard)', () => {
    const SPACE = 0x20;
    const CHK_OFF = 148;
    const CHK_LEN = 8;
    const CHK_DIGITS = 6;
    const tar = buildTar([entries[0]]);
    // Recalcule le checksum en comptant le champ comme des espaces (0x20).
    const header = Buffer.from(tar.subarray(0, BLOCK));
    const stored = parseInt(header.toString('utf8', CHK_OFF, CHK_OFF + CHK_DIGITS), OCTAL);
    const sum = Array.from(header).reduce((a, b, idx) => a + (idx >= CHK_OFF && idx < CHK_OFF + CHK_LEN ? SPACE : b), 0);
    expect(sum).toBe(stored);
  });
});
