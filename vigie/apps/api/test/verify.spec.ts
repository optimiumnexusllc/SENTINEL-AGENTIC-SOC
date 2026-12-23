import { createHash, createHmac } from 'node:crypto';
import { extractFromPdf, verifyArchive, verifySnapshot, type ArchivedReceipt } from '../src/compliance/verify';
import { canonicalSnapshot, type ArchivalSnapshot } from '../src/platform/snapshot';

const KEY = 'cle-de-sceau-de-test';
const SHA256_HEX_LEN = 64; // 32 octets en hexadécimal
// Comptes factices de l'instantané (constantes nommées pour le linteur).
const S_TENANTS = 4;
const S_ISSUED = 3;
const S_ARCHIVED = 2;
const S_UNARCHIVED = 1;
const S_NEVER = 1;
const S_ISSUANCES = 5;
const S_TAMPERED_ARCHIVED = 3;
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

describe('Vérificateur d’archive — type SNAPSHOT (posture du parc)', () => {
  const snapshot = (): ArchivalSnapshot => ({
    generated_at: '2026-12-23T19:00:00.000Z',
    metrics: {
      tenants: S_TENANTS,
      issued: S_ISSUED,
      archived: S_ARCHIVED,
      unarchived: S_UNARCHIVED,
      never_issued: S_NEVER,
      issuances: S_ISSUANCES,
      last_at: '2026-12-23T18:00:00.000Z',
    },
    unarchived_tenants: [{ id: 'a-1', slug: 'alpha', last_issued_at: '2026-12-21T10:00:00Z', last_signed: true, last_timestamped: false }],
  });
  const sealedDoc = (snap: ArchivalSnapshot, withKey: boolean): { digest: string; seal: string | null; snapshot: ArchivalSnapshot } => {
    const digest = createHash('sha256').update(canonicalSnapshot(snap), 'utf8').digest('hex');
    const seal = withKey ? createHmac('sha256', KEY).update(digest, 'utf8').digest('hex') : null;
    return { digest, seal, snapshot: snap };
  };

  it('valide un instantané cohérent et scellé (avec clé)', () => {
    const r = verifySnapshot({ sealed: sealedDoc(snapshot(), true), key: KEY });
    expect(r.ok).toBe(true);
    const s = byName(r);
    expect(s['empreinte_recalculee']).toBe('ok');
    expect(s['sceau_hmac']).toBe('ok');
  });

  it('détecte une altération du contenu (empreinte recalculée divergente)', () => {
    const doc = sealedDoc(snapshot(), true);
    doc.snapshot.metrics.archived = S_TAMPERED_ARCHIVED; // on falsifie un compteur après scellement
    const r = verifySnapshot({ sealed: doc, key: KEY });
    expect(r.ok).toBe(false);
    expect(byName(r)['empreinte_recalculee']).toBe('fail');
  });

  it('détecte un sceau falsifié via le HMAC (mauvaise clé)', () => {
    const r = verifySnapshot({ sealed: sealedDoc(snapshot(), true), key: 'mauvaise-cle' });
    expect(r.ok).toBe(false);
    expect(byName(r)['sceau_hmac']).toBe('fail');
  });

  it('ignore honnêtement le HMAC sans clé, le contenu restant vérifié', () => {
    const r = verifySnapshot({ sealed: sealedDoc(snapshot(), true) });
    expect(r.ok).toBe(true);
    const s = byName(r);
    expect(s['empreinte_recalculee']).toBe('ok');
    expect(s['sceau_hmac']).toBe('skipped');
  });
});
