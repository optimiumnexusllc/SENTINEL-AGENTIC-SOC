// Requête d'horodatage RFC 3161 (TimeStampReq, encodée DER) à partir de
// l'empreinte SHA-256 du relevé. Fonctions PURES ; aucun réseau ici — l'échange
// avec une Autorité d'Horodatage (TSA) est une étape opérationnelle (RUNBOOK) :
//   curl -H 'Content-Type: application/timestamp-query' --data-binary @req.tsq <TSA>
// Vigie produit exactement les octets à poster ; la réponse (.tsr) est archivée
// avec le relevé et vérifiable par `openssl ts -verify`.
//
//   TimeStampReq ::= SEQUENCE {
//     version        INTEGER { v1(1) },
//     messageImprint MessageImprint,
//     nonce          INTEGER OPTIONAL,
//     certReq        BOOLEAN DEFAULT FALSE }
//   MessageImprint ::= SEQUENCE { hashAlgorithm AlgorithmIdentifier, hashedMessage OCTET STRING }

import { randomBytes } from 'node:crypto';

const TAG_BOOLEAN = 0x01;
const TAG_INTEGER = 0x02;
const TAG_OCTET_STRING = 0x04;
const TAG_NULL = 0x05;
const TAG_OID = 0x06;
const TAG_SEQUENCE = 0x30;

const LEN_SHORT_MAX = 0x7f;
const LEN_LONG_1 = 0x81;
const LEN_LONG_2 = 0x82;
const BYTE = 0x100;

const NONCE_BYTES = 8;
const NONCE_HIGH_MASK = 0x7f; // force un entier positif (bit de poids fort à 0)

// OID du SHA-256 : 2.16.840.1.101.3.4.2.1 (octets du contenu, hors tag/longueur).
const SHA256_OID_BODY = Buffer.from('608648016503040201', 'hex');
const DER_TRUE = Buffer.from('ff', 'hex');
const DER_VERSION_V1 = Buffer.from([1]);

function derLength(n: number): Buffer {
  if (n <= LEN_SHORT_MAX) return Buffer.from([n]);
  if (n < BYTE) return Buffer.from([LEN_LONG_1, n]);
  return Buffer.from([LEN_LONG_2, Math.floor(n / BYTE), n % BYTE]);
}

function tlv(tag: number, value: Buffer): Buffer {
  return Buffer.concat([Buffer.from([tag]), derLength(value.length), value]);
}

/**
 * Construit une TimeStampReq DER pour l'empreinte hex (SHA-256, 64 car.).
 * `nonce` est injectable pour des tests déterministes ; sinon aléatoire.
 */
export function timestampQuery(digestHex: string, nonce: Buffer = randomBytes(NONCE_BYTES)): Buffer {
  const hashed = Buffer.from(digestHex, 'hex');
  const algId = tlv(TAG_SEQUENCE, Buffer.concat([tlv(TAG_OID, SHA256_OID_BODY), tlv(TAG_NULL, Buffer.alloc(0))]));
  const messageImprint = tlv(TAG_SEQUENCE, Buffer.concat([algId, tlv(TAG_OCTET_STRING, hashed)]));

  const nonceBody = Buffer.from(nonce);
  nonceBody[0] = nonceBody[0] & NONCE_HIGH_MASK; // entier positif
  const version = tlv(TAG_INTEGER, DER_VERSION_V1);
  const nonceInt = tlv(TAG_INTEGER, nonceBody);
  const certReq = tlv(TAG_BOOLEAN, DER_TRUE);

  return tlv(TAG_SEQUENCE, Buffer.concat([version, messageImprint, nonceInt, certReq]));
}

export const SHA256_OID_DER = tlv(TAG_OID, SHA256_OID_BODY); // exposé pour les tests
