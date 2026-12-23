// Générateur PDF minimal mais VALIDE (sans dépendance) pour un relevé texte :
// polices standard (Helvetica / Helvetica-Bold, non embarquées), texte échappé,
// pagination à hauteur de ligne fixe, flux de contenu NON compressé (lisible,
// vérifiable). Suffisant pour un document textuel ; pas un moteur de mise en page.

export type PdfBlock =
  | { kind: 'h1'; text: string }
  | { kind: 'h2'; text: string }
  | { kind: 'p'; text: string }
  | { kind: 'spacer' };

export interface PdfDoc {
  blocks: PdfBlock[];
}

const PAGE_W = 595; // A4 en points
const PAGE_H = 842;
const MARGIN = 54;
const LINE_H = 16;
const TITLE_SIZE = 16;
const H2_SIZE = 12;
const BODY_SIZE = 10;
const WRAP_CHARS = 92; // enveloppe approx. à BODY_SIZE sur la largeur utile
const LINES_PER_PAGE = 44; // (PAGE_H - 2*MARGIN) / LINE_H, avec marge de sécurité
const FIRST_PAGE_OBJ = 5; // 1 catalog, 2 pages, 3/4 fontes, puis paires page/flux
const PAGE_STRIDE = 2; // deux objets par page : la page et son flux de contenu
const XREF_OFFSET_WIDTH = 10; // largeur fixe des offsets dans la table xref

interface Line {
  text: string;
  bold: boolean;
  size: number;
}

function esc(s: string): string {
  // Échappe les caractères spéciaux PDF sans regex (\\, puis parenthèses).
  return s.split('\\').join('\\\\').split('(').join('\\(').split(')').join('\\)');
}

function wrap(text: string, max: number): string[] {
  const words = text.split(' ');
  const lines = words.reduce<string[]>((acc, word) => {
    const last = acc[acc.length - 1];
    if (last !== undefined && (last + ' ' + word).length <= max) {
      return [...acc.slice(0, -1), last + ' ' + word];
    }
    return [...acc, word];
  }, []);
  return lines.length > 0 ? lines : [''];
}

function toLines(blocks: PdfBlock[]): Line[] {
  return blocks.flatMap((b) => {
    if (b.kind === 'h1') return [{ text: b.text, bold: true, size: TITLE_SIZE }, { text: '', bold: false, size: BODY_SIZE }];
    if (b.kind === 'h2') return [{ text: '', bold: false, size: BODY_SIZE }, { text: b.text, bold: true, size: H2_SIZE }];
    if (b.kind === 'spacer') return [{ text: '', bold: false, size: BODY_SIZE }];
    return wrap(b.text, WRAP_CHARS).map((t) => ({ text: t, bold: false, size: BODY_SIZE }));
  });
}

function chunk(lines: Line[], perPage: number): Line[][] {
  const count = Math.max(1, Math.ceil(lines.length / perPage));
  return Array.from({ length: count }, (_u, i) => lines.slice(i * perPage, (i + 1) * perPage));
}

function contentStream(lines: Line[]): string {
  const start = `BT ${MARGIN} ${PAGE_H - MARGIN} Td`;
  const body = lines
    .map((l) => `/${l.bold ? 'HB' : 'H'} ${l.size} Tf (${esc(l.text)}) Tj 0 -${LINE_H} Td`)
    .join('\n');
  return `${start}\n${body}\nET`;
}

/** Construit un PDF (Buffer) à partir des blocs. Déterministe. */
export function buildPdf(doc: PdfDoc): Buffer {
  const pages = chunk(toLines(doc.blocks), LINES_PER_PAGE);
  const pageObjNums = pages.map((_p, i) => FIRST_PAGE_OBJ + i * PAGE_STRIDE);

  const objects: string[] = [];
  objects.push(`<< /Type /Catalog /Pages 2 0 R >>`);
  objects.push(`<< /Type /Pages /Kids [${pageObjNums.map((n) => `${n} 0 R`).join(' ')}] /Count ${pages.length} >>`);
  objects.push(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>`);
  objects.push(`<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>`);
  pages.forEach((pageLines, i) => {
    const contentNum = FIRST_PAGE_OBJ + i * PAGE_STRIDE + 1;
    objects.push(
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_W} ${PAGE_H}] ` +
        `/Resources << /Font << /H 3 0 R /HB 4 0 R >> >> /Contents ${contentNum} 0 R >>`,
    );
    const stream = contentStream(pageLines);
    objects.push(`<< /Length ${Buffer.byteLength(stream, 'latin1')} >>\nstream\n${stream}\nendstream`);
  });

  const header = '%PDF-1.4\n';
  const serialized = objects.map((body, i) => `${i + 1} 0 obj\n${body}\nendobj\n`);
  // Offsets cumulés de chaque objet (pour la table xref).
  const offsets = serialized.reduce<number[]>(
    (acc, s) => {
      acc.push(acc[acc.length - 1] + Buffer.byteLength(s, 'latin1'));
      return acc;
    },
    [Buffer.byteLength(header, 'latin1')],
  );
  const bodyStr = serialized.join('');
  const xrefStart = offsets[offsets.length - 1];
  const pad = (n: number): string => String(n).padStart(XREF_OFFSET_WIDTH, '0');
  const xrefRows = objects.map((_o, i) => `${pad(offsets[i])} 00000 n \n`).join('');
  const xref =
    `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${xrefRows}` +
    `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;

  return Buffer.from(header + bodyStr + xref, 'latin1');
}
