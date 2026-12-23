import { SHA256_OID_DER, timestampQuery } from '../src/compliance/tsa';

const DIGEST = '9f1c4e7a2b6d8f05e3a1c7b9d2f4068a1c3e5079b2d4f6081a3c5e7092b4d6f81';
const TAG_SEQUENCE = 0x30;
const LEN_LONG_1 = 0x81; // marqueur « longueur sur 1 octet suivant »
const HEADER_LONG = 3; // tag + 0x81 + LL
const HEADER_SHORT = 2; // tag + longueur courte
const FIXED_NONCE = Buffer.from('1122334455667788', 'hex');

describe('Requête d’horodatage RFC 3161 (TimeStampReq DER)', () => {
  it('encode une SEQUENCE contenant l’OID SHA-256 et l’empreinte', () => {
    const tsq = timestampQuery(DIGEST, FIXED_NONCE);
    expect(tsq[0]).toBe(TAG_SEQUENCE); // DER : SEQUENCE en tête
    expect(tsq.includes(SHA256_OID_DER)).toBe(true); // algorithme SHA-256
    expect(tsq.includes(Buffer.from(DIGEST, 'hex'))).toBe(true); // hashedMessage
  });

  it('est déterministe à nonce fixé', () => {
    expect(timestampQuery(DIGEST, FIXED_NONCE).equals(timestampQuery(DIGEST, FIXED_NONCE))).toBe(true);
  });

  it('la longueur déclarée correspond au contenu (DER bien formé)', () => {
    const tsq = timestampQuery(DIGEST, FIXED_NONCE);
    // Octet de longueur court ou long (0x81) ; ici le contenu > 127 octets -> 0x81 LL.
    const isLong = tsq[1] === LEN_LONG_1;
    const declared = isLong ? tsq[2] : tsq[1];
    const headerLen = isLong ? HEADER_LONG : HEADER_SHORT;
    expect(declared).toBe(tsq.length - headerLen);
  });
});
