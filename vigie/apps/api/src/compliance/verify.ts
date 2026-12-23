// Vérification d'une archive de relevé, en primitives PURES — côté auditeur.
//
// Prouve, SANS rejouer la génération :
//  1. cohérence empreinte : l'empreinte du reçu == celle imprimée dans le PDF ;
//  2. cohérence sceau : le sceau du reçu == celui imprimé dans le PDF ;
//  3. authenticité du sceau : HMAC-SHA256(empreinte, clé) == sceau (si clé fournie).
//
// Honnête sur sa portée : ceci atteste que les artefacts archivés sont cohérents
// entre eux et scellés par l'instance détentrice de la clé. Cela n'atteste PAS
// que l'empreinte reflète la posture VIVANTE du tenant (ré-émettre pour cela).
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { canonicalSnapshot, type ArchivalSnapshot } from '../platform/snapshot';

const EMPREINTE_LABEL = 'Empreinte (sha256) : ';
const SCEAU_LABEL = 'Sceau (hmac-sha256) : ';
const HEX = '0123456789abcdef';

export interface ArchivedReceipt {
  tenant: string;
  digest: string;
  seal: string | null;
  signed: boolean;
}

export type CheckStatus = 'ok' | 'fail' | 'skipped';

export interface VerifyCheck {
  name: string;
  status: CheckStatus;
  detail: string;
}

export interface VerifyResult {
  ok: boolean; // vrai si aucun contrôle n'est en échec
  checks: VerifyCheck[];
}

// Extrait le jeton hexadécimal qui suit un libellé dans le texte du PDF, sans
// expression régulière : on coupe après le libellé et on garde le préfixe hex.
function valueAfter(text: string, label: string): string | null {
  const idx = text.indexOf(label);
  if (idx < 0) return null;
  const rest = text.slice(idx + label.length);
  const hex = Array.from(rest)
    .reduce<{ out: string; done: boolean }>(
      (acc, ch) => (acc.done || !HEX.includes(ch.toLowerCase()) ? { out: acc.out, done: true } : { out: acc.out + ch, done: false }),
      { out: '', done: false },
    ).out;
  return hex.length > 0 ? hex : null;
}

/** Empreinte et sceau tels qu'imprimés dans le texte du relevé PDF. */
export function extractFromPdf(pdfText: string): { digest: string | null; seal: string | null } {
  return { digest: valueAfter(pdfText, EMPREINTE_LABEL), seal: valueAfter(pdfText, SCEAU_LABEL) };
}

// Comparaison à temps constant de deux hex de même longueur (sinon false).
function hexEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  return timingSafeEqual(Buffer.from(a, 'hex'), Buffer.from(b, 'hex'));
}

function check(name: string, condition: boolean, okDetail: string, failDetail: string): VerifyCheck {
  return condition ? { name, status: 'ok', detail: okDetail } : { name, status: 'fail', detail: failDetail };
}

/**
 * Vérifie une archive à partir du texte du PDF, du reçu, et (optionnellement) de
 * la clé de sceau. La clé étant symétrique, seul le détenteur peut recalculer le
 * HMAC ; sans clé, ce contrôle est « skipped » (signalé honnêtement).
 */
export function verifyArchive(input: { pdfText: string; receipt: ArchivedReceipt; key?: string }): VerifyResult {
  const { pdfText, receipt, key } = input;
  const fromPdf = extractFromPdf(pdfText);
  const checks: VerifyCheck[] = [];

  checks.push(
    fromPdf.digest === null
      ? { name: 'empreinte_pdf', status: 'fail', detail: 'empreinte absente du PDF' }
      : check('empreinte_pdf_vs_recu', hexEqual(fromPdf.digest, receipt.digest),
          'empreinte du reçu == empreinte du PDF', `divergence: PDF=${fromPdf.digest} reçu=${receipt.digest}`),
  );

  const sealCheck = ((): VerifyCheck => {
    if (receipt.seal === null) return { name: 'sceau_pdf_vs_recu', status: 'skipped', detail: 'reçu non scellé' };
    if (fromPdf.seal === null) return { name: 'sceau_pdf_vs_recu', status: 'fail', detail: 'sceau absent du PDF' };
    return check('sceau_pdf_vs_recu', hexEqual(fromPdf.seal, receipt.seal),
      'sceau du reçu == sceau du PDF', `divergence: PDF=${fromPdf.seal} reçu=${receipt.seal}`);
  })();
  checks.push(sealCheck);

  const hmacCheck = ((): VerifyCheck => {
    if (!key) return { name: 'sceau_hmac', status: 'skipped', detail: 'clé de sceau non fournie' };
    if (receipt.seal === null) return { name: 'sceau_hmac', status: 'skipped', detail: 'reçu non scellé' };
    const recomputed = createHmac('sha256', key).update(receipt.digest, 'utf8').digest('hex');
    return check('sceau_hmac', hexEqual(recomputed, receipt.seal),
      'HMAC-SHA256(empreinte, clé) == sceau (origine attestée)', 'HMAC recalculé != sceau (clé erronée ou altération)');
  })();
  checks.push(hmacCheck);

  return { ok: checks.every((c) => c.status !== 'fail'), checks };
}

// Document d'instantané archivé (snapshot.json) : empreinte, sceau et contenu.
export interface SealedSnapshotDoc {
  digest: string;
  seal: string | null;
  snapshot: ArchivalSnapshot;
}

/**
 * Vérifie une archive de type SNAPSHOT (posture d'archivage du parc), côté
 * auditeur. Contrairement au relevé, il n'y a qu'un artefact : on RECALCULE
 * l'empreinte depuis le JSON canonique et on la confronte à l'empreinte stockée
 * (preuve que le contenu n'a pas été modifié), puis on vérifie le HMAC si la clé
 * est fournie. La date (jeton .tsr) se valide par `openssl ts -verify`.
 */
export function verifySnapshot(input: { sealed: SealedSnapshotDoc; key?: string }): VerifyResult {
  const { sealed, key } = input;
  const checks: VerifyCheck[] = [];

  const recomputed = createHash('sha256').update(canonicalSnapshot(sealed.snapshot), 'utf8').digest('hex');
  checks.push(
    check('empreinte_recalculee', hexEqual(recomputed, sealed.digest),
      'empreinte recalculée == empreinte stockée (contenu intègre)',
      `divergence: recalculée=${recomputed} stockée=${sealed.digest}`),
  );

  const hmacCheck = ((): VerifyCheck => {
    if (!key) return { name: 'sceau_hmac', status: 'skipped', detail: 'clé de sceau non fournie' };
    if (sealed.seal === null) return { name: 'sceau_hmac', status: 'skipped', detail: 'instantané non scellé' };
    const expected = createHmac('sha256', key).update(sealed.digest, 'utf8').digest('hex');
    return check('sceau_hmac', hexEqual(expected, sealed.seal),
      'HMAC-SHA256(empreinte, clé) == sceau (origine attestée)', 'HMAC recalculé != sceau (clé erronée ou altération)');
  })();
  checks.push(hmacCheck);

  return { ok: checks.every((c) => c.status !== 'fail'), checks };
}
