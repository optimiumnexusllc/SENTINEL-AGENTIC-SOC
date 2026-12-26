import { auditToCsv, type AuditCsvRow } from '../src/audit/audit-csv';

const HEADER = 'at,actor,action,target,detail';
const CRLF = '\r\n';
const EXPECTED_LINES = 3; // en-tête + 2 lignes

function row(over: Partial<AuditCsvRow> = {}): AuditCsvRow {
  return { at: '2026-12-26T10:00:00.000Z', actor: 'u-a', action: 'risk_accept', target: 'vulnerability', detail: { id: 'v1' }, ...over };
}

describe('auditToCsv', () => {
  it('écrit l’en-tête et une ligne par entrée, terminées en CRLF', () => {
    const csv = auditToCsv([row(), row({ action: 'vuln_recompute', detail: {} })]);
    const lines = csv.split(CRLF).filter((l) => l.length > 0);
    expect(lines).toHaveLength(EXPECTED_LINES);
    expect(lines[0]).toBe(HEADER);
    expect(csv.endsWith(CRLF)).toBe(true);
  });

  it('sérialise le détail JSON en une cellule échappée (contient des virgules → guillemets)', () => {
    const csv = auditToCsv([row({ detail: { id: 'v1', reason: 'patch, bientôt' } })]);
    // La cellule detail est entre guillemets car le JSON contient une virgule.
    expect(csv).toContain('"{""id"":""v1"",""reason"":""patch, bientôt""}"');
  });

  it('échappe guillemets, virgules et sauts de ligne dans les champs texte', () => {
    const csv = auditToCsv([row({ actor: 'a,b', action: 'x"y', target: 'ligne1\nligne2' })]);
    expect(csv).toContain('"a,b"');
    expect(csv).toContain('"x""y"');
    expect(csv).toContain('"ligne1\nligne2"');
  });

  it('rend une cellule vide pour un target nul et un détail nul', () => {
    const csv = auditToCsv([row({ target: null, detail: null })]);
    const dataLine = csv.split(CRLF)[1] ?? '';
    // target et detail vides -> la ligne se termine par deux virgules puis vide.
    expect(dataLine.endsWith('risk_accept,,')).toBe(true);
  });

  it('rend seulement l’en-tête pour une piste vide', () => {
    expect(auditToCsv([])).toBe(`${HEADER}${CRLF}`);
  });
});
