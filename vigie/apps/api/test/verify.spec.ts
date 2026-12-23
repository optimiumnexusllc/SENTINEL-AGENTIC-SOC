import { createHmac } from 'node:crypto';
import { extractFromPdf, verifyArchive, type ArchivedReceipt } from '../src/compliance/verify';

const KEY = 'cle-de-sceau-de-test';
const SHA256_HEX_LEN = 64; // 32 octets en hexadécimal
const DIGEST = 'a'.repeat(SHA256_HEX_LEN); // empreinte hex factice
const SEAL = createHmac('sha256', KEY).update(DIGEST, 'utf8').digest('hex');

// Fragment de texte de relevé tel que buildPdf l'imprime (empreinte + sceau).
const pdfText = (digest: string, seal: string | null): string =>
  [
    'Releve de conformite - Vigie',
    'Scellement',
    `Empreinte (sha256) : ${digest}`,
    seal === null ? 'Sceau : non scelle (aucune cle configuree)' : `Sceau (hmac-sha256) : ${seal}`,
    'OPTIMIUM NEXUS LLC - Vigie',
  ].join('\n');

const receipt = (over: Partial<ArchivedReceipt> = {}): ArchivedReceipt => ({
  tenant: 't',
  digest: DIGEST,
  seal: SEAL,
  signed: true,
  ...over,
});

const byName = (r: ReturnType<typeof verifyArchive>): Record<string, string> =>
  Object.fromEntries(r.checks.map((c) => [c.name, c.status]));

describe('Vérificateur d’archive (côté auditeur, pur)', () => {
  it('extrait l’empreinte et le sceau du texte du PDF', () => {
    const got = extractFromPdf(pdfText(DIGEST, SEAL));
    expect(got.digest).toBe(DIGEST);
    expect(got.seal).toBe(SEAL);
  });

  it('valide une archive cohérente et correctement scellée (avec clé)', () => {
    const r = verifyArchive({ pdfText: pdfText(DIGEST, SEAL), receipt: receipt(), key: KEY });
    expect(r.ok).toBe(true);
    const s = byName(r);
    expect(s['empreinte_pdf_vs_recu']).toBe('ok');
    expect(s['sceau_pdf_vs_recu']).toBe('ok');
    expect(s['sceau_hmac']).toBe('ok');
  });

  it('détecte une empreinte divergente entre reçu et PDF', () => {
    const r = verifyArchive({ pdfText: pdfText(DIGEST, SEAL), receipt: receipt({ digest: 'b'.repeat(SHA256_HEX_LEN) }), key: KEY });
    expect(r.ok).toBe(false);
    expect(byName(r)['empreinte_pdf_vs_recu']).toBe('fail');
  });

  it('détecte un sceau falsifié via le HMAC (mauvaise clé → échec)', () => {
    const r = verifyArchive({ pdfText: pdfText(DIGEST, SEAL), receipt: receipt(), key: 'mauvaise-cle' });
    expect(r.ok).toBe(false);
    expect(byName(r)['sceau_hmac']).toBe('fail');
  });

  it('ignore honnêtement le HMAC quand aucune clé n’est fournie', () => {
    const r = verifyArchive({ pdfText: pdfText(DIGEST, SEAL), receipt: receipt() });
    expect(r.ok).toBe(true); // rien n'est en échec
    expect(byName(r)['sceau_hmac']).toBe('skipped');
  });

  it('traite un relevé non scellé sans faux positif', () => {
    const r = verifyArchive({ pdfText: pdfText(DIGEST, null), receipt: receipt({ seal: null, signed: false }), key: KEY });
    expect(r.ok).toBe(true);
    const s = byName(r);
    expect(s['empreinte_pdf_vs_recu']).toBe('ok');
    expect(s['sceau_pdf_vs_recu']).toBe('skipped');
    expect(s['sceau_hmac']).toBe('skipped');
  });
});
