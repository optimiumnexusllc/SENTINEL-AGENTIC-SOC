// Client d'archivage compatible S3 écrit from scratch (signature AWS SigV4),
// sans dépendance SDK — cohérent avec pdf.ts / tsa.ts. Sert à pousser le relevé
// scellé, son jeton d'horodatage et son reçu vers un coffre d'objets WORM.
// Toute la configuration vient de l'environnement (OpenBao en production) ;
// aucun secret n'est journalisé.
import { createHash, createHmac } from 'node:crypto';

const REGION_DEFAULT = 'us-east-1';
const SERVICE = 's3';
const ALGO = 'AWS4-HMAC-SHA256';
const TERMINATOR = 'aws4_request';
const PUT_TIMEOUT_MS = 10_000;
const HTTP_OK_MIN = 200;
const HTTP_OK_MAX = 300; // exclu
const DATE_END = 8; // YYYYMMDD (longueur de la date courte dans l'horodatage amz)
const PAD2 = 2; // largeur de champ zéro-paddé (mois, jour, heures, minutes, secondes)

export interface ArchiveConfig {
  endpoint: string; // ex : https://s3.eu-west-3.amazonaws.com ou http://minio:9000
  bucket: string;
  region: string;
  accessKey: string;
  secretKey: string;
}

const ENDPOINT_ENV = 'COMPLIANCE_ARCHIVE_ENDPOINT';
const BUCKET_ENV = 'COMPLIANCE_ARCHIVE_BUCKET';
const REGION_ENV = 'COMPLIANCE_ARCHIVE_REGION';
const ACCESS_KEY_ENV = 'COMPLIANCE_ARCHIVE_ACCESS_KEY';
const SECRET_KEY_ENV = 'COMPLIANCE_ARCHIVE_SECRET_KEY';

/**
 * Lit la configuration d'archivage depuis l'environnement. Renvoie null si le
 * coffre n'est pas configuré (endpoint/bucket/clés absents) — l'archivage est
 * alors simplement non tenté, pas en échec.
 */
export function archiveConfigFromEnv(env: NodeJS.ProcessEnv): ArchiveConfig | null {
  const endpoint = env[ENDPOINT_ENV];
  const bucket = env[BUCKET_ENV];
  const accessKey = env[ACCESS_KEY_ENV];
  const secretKey = env[SECRET_KEY_ENV];
  if (!endpoint || !bucket || !accessKey || !secretKey) return null;
  return { endpoint, bucket, region: env[REGION_ENV] || REGION_DEFAULT, accessKey, secretKey };
}

function sha256Hex(data: Buffer | string): string {
  return createHash('sha256').update(data).digest('hex');
}

const pad2 = (n: number): string => String(n).padStart(PAD2, '0');

// Horodatage SigV4 "basic ISO" : AAAAMMJJTHHMMSSZ (UTC, sans tirets ni deux-points).
// Construit par composants plutôt que par expression régulière.
function amzTimestamp(now: Date): string {
  const d = `${now.getUTCFullYear()}${pad2(now.getUTCMonth() + 1)}${pad2(now.getUTCDate())}`;
  const t = `${pad2(now.getUTCHours())}${pad2(now.getUTCMinutes())}${pad2(now.getUTCSeconds())}`;
  return `${d}T${t}Z`;
}

// Retire les '/' finals d'un endpoint (récursif, sans expression régulière).
function stripTrailingSlash(s: string): string {
  return s.endsWith('/') ? stripTrailingSlash(s.slice(0, -1)) : s;
}

function hmac(key: Buffer | string, data: string): Buffer {
  return createHmac('sha256', key).update(data, 'utf8').digest();
}

// Clé de signature SigV4 : chaîne de HMAC (date -> région -> service -> terminateur).
function signingKey(secretKey: string, dateStamp: string, region: string): Buffer {
  const kDate = hmac(`AWS4${secretKey}`, dateStamp);
  const kRegion = hmac(kDate, region);
  const kService = hmac(kRegion, SERVICE);
  return hmac(kService, TERMINATOR);
}

// Encodage RFC 3986 d'un chemin d'objet en conservant les séparateurs '/'.
// Les clés produites par ce module sont volontairement limitées à
// [A-Za-z0-9-_./], donc encodeURIComponent suffit (aucune expression régulière).
function encodeKeyPath(key: string): string {
  return key
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
}

/**
 * Dépose un objet (PUT path-style) dans le coffre S3, signé SigV4. Renvoie true
 * si le coffre a accusé réception (2xx), false sinon (réseau, délai, refus) —
 * jamais d'exception propagée : l'appelant décide quoi faire d'un échec.
 */
export async function archivePut(
  cfg: ArchiveConfig,
  key: string,
  body: Buffer,
  contentType: string,
  now: Date = new Date(),
): Promise<boolean> {
  const url = new URL(`${stripTrailingSlash(cfg.endpoint)}/${cfg.bucket}/${encodeKeyPath(key)}`);
  const host = url.host;
  const amzDate = amzTimestamp(now);
  const dateStamp = amzDate.slice(0, DATE_END);
  const payloadHash = sha256Hex(body);

  const canonicalHeaders =
    `host:${host}\n` + `x-amz-content-sha256:${payloadHash}\n` + `x-amz-date:${amzDate}\n`;
  const signedHeaders = 'host;x-amz-content-sha256;x-amz-date';
  const canonicalRequest = [
    'PUT',
    url.pathname,
    '', // pas de query string
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const scope = `${dateStamp}/${cfg.region}/${SERVICE}/${TERMINATOR}`;
  const stringToSign = [ALGO, amzDate, scope, sha256Hex(canonicalRequest)].join('\n');
  const signature = createHmac('sha256', signingKey(cfg.secretKey, dateStamp, cfg.region))
    .update(stringToSign, 'utf8')
    .digest('hex');
  const authorization =
    `${ALGO} Credential=${cfg.accessKey}/${scope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), PUT_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      method: 'PUT',
      headers: {
        Host: host,
        'x-amz-content-sha256': payloadHash,
        'x-amz-date': amzDate,
        Authorization: authorization,
        'Content-Type': contentType,
      },
      body: new Uint8Array(body),
      signal: controller.signal,
    });
    return res.status >= HTTP_OK_MIN && res.status < HTTP_OK_MAX;
  } catch {
    return false; // coffre injoignable / délai dépassé
  } finally {
    clearTimeout(timer);
  }
}
