import { buildPdf } from '../src/compliance/pdf';

describe('Générateur PDF minimal (déterministe, valide)', () => {
  it('produit un PDF structurellement valide', () => {
    const buf = buildPdf({
      blocks: [
        { kind: 'h1', text: 'Releve de conformite' },
        { kind: 'p', text: 'CRA art. 14 : signalement fabricant' },
      ],
    });
    const s = buf.toString('latin1');
    expect(s.startsWith('%PDF-1.')).toBe(true);
    expect(s).toContain('/Type /Catalog');
    expect(s).toContain('/Type /Page');
    expect(s).toContain('/BaseFont /Helvetica');
    expect(s.includes('xref') && s.includes('startxref') && s.trimEnd().endsWith('%%EOF')).toBe(true);
    // Le texte apparaît dans le flux (non compressé) et reste lisible.
    expect(s).toContain('CRA art. 14');
  });

  it('échappe les parenthèses et paginise les longs contenus', () => {
    const MANY_LINES = 120; // > 44 lignes/page -> plusieurs pages
    const many = Array.from({ length: MANY_LINES }, (_u, i) => ({ kind: 'p' as const, text: `ligne (${i})` }));
    const buf = buildPdf({ blocks: many });
    const s = buf.toString('latin1');
    // parenthèses échappées dans le flux
    expect(s).toContain('ligne \\(0\\)');
    // plus d'une page -> plusieurs objets /Type /Page
    const pageCount = s.split('/Type /Page').length - 1;
    expect(pageCount).toBeGreaterThan(1);
  });
});
