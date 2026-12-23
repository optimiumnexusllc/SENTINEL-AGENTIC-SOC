import { createHash } from 'node:crypto';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { archiveConfigFromEnv, archivePut, type ArchiveConfig } from '../src/compliance/archive';

interface Captured {
  method: string;
  url: string;
  authorization: string;
  contentSha: string;
  contentType: string;
  body: Buffer;
}

const OK_STATUS = 200;
const FAIL_STATUS = 500;

describe('Client d’archivage S3 (SigV4, from scratch)', () => {
  let srv: Server;
  let endpoint: string;
  let captured: Captured | null = null;
  let respond = OK_STATUS;

  const collect = (req: IncomingMessage): Promise<Buffer> =>
    new Promise((resolve) => {
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', () => resolve(Buffer.concat(chunks)));
    });

  beforeAll(async () => {
    srv = createServer(async (req, res) => {
      const body = await collect(req);
      captured = {
        method: req.method ?? '',
        url: req.url ?? '',
        authorization: req.headers['authorization'] ?? '',
        contentSha: (req.headers['x-amz-content-sha256'] as string) ?? '',
        contentType: req.headers['content-type'] ?? '',
        body,
      };
      res.writeHead(respond); // méthode (pas d'affectation sur le paramètre res)
      res.end('ok');
    });
    await new Promise<void>((r) => srv.listen(0, '127.0.0.1', r));
    const { port } = srv.address() as AddressInfo;
    endpoint = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    await new Promise<void>((r) => srv.close(() => r()));
  });

  const cfg = (): ArchiveConfig => ({
    endpoint,
    bucket: 'vigie-worm',
    region: 'eu-west-3',
    accessKey: 'AKIATEST',
    secretKey: 'secret-de-test',
  });

  it('dépose l’objet (PUT path-style) et renvoie true sur 2xx', async () => {
    respond = OK_STATUS;
    const body = Buffer.from('relevé-pdf-octets');
    const ok = await archivePut(cfg(), 'releves/tenant-a/abcd/releve.pdf', body, 'application/pdf');
    expect(ok).toBe(true);
    expect(captured).not.toBeNull();
    const cap = captured as Captured;
    expect(cap.method).toBe('PUT');
    expect(cap.url).toBe('/vigie-worm/releves/tenant-a/abcd/releve.pdf'); // path-style, bucket dans le chemin
    expect(cap.contentType).toBe('application/pdf');
    expect(cap.body.equals(body)).toBe(true); // octets relayés intègres
  });

  it('signe la requête (SigV4) : empreinte de charge et en-tête Authorization cohérents', async () => {
    respond = OK_STATUS;
    const body = Buffer.from('charge-utile');
    await archivePut(cfg(), 'releves/tenant-a/ef01/receipt.json', body, 'application/json');
    const cap = captured as Captured;
    // L'empreinte signée est bien le SHA-256 du corps (intégrité de la charge).
    expect(cap.contentSha).toBe(createHash('sha256').update(body).digest('hex'));
    // Authorization SigV4 : algorithme, portée s3/aws4_request, clé d'accès, signature.
    expect(cap.authorization.startsWith('AWS4-HMAC-SHA256 ')).toBe(true);
    expect(cap.authorization).toContain('Credential=AKIATEST/');
    expect(cap.authorization).toContain('/eu-west-3/s3/aws4_request');
    expect(cap.authorization).toContain('SignedHeaders=host;x-amz-content-sha256;x-amz-date');
    expect(cap.authorization).toContain('Signature=');
  });

  it('dégrade honnêtement (false) quand le coffre refuse (5xx)', async () => {
    respond = FAIL_STATUS;
    const ok = await archivePut(cfg(), 'releves/tenant-a/dead/releve.pdf', Buffer.from('x'), 'application/pdf');
    expect(ok).toBe(false); // pas d'exception : l'appelant journalise et poursuit
  });

  it('considère le coffre non configuré si des variables manquent', () => {
    expect(archiveConfigFromEnv({})).toBeNull();
    expect(
      archiveConfigFromEnv({
        COMPLIANCE_ARCHIVE_ENDPOINT: endpoint,
        COMPLIANCE_ARCHIVE_BUCKET: 'b',
        // clés absentes
      }),
    ).toBeNull();
    const full = archiveConfigFromEnv({
      COMPLIANCE_ARCHIVE_ENDPOINT: endpoint,
      COMPLIANCE_ARCHIVE_BUCKET: 'b',
      COMPLIANCE_ARCHIVE_ACCESS_KEY: 'k',
      COMPLIANCE_ARCHIVE_SECRET_KEY: 's',
    });
    expect(full).not.toBeNull();
    expect((full as ArchiveConfig).region).toBe('us-east-1'); // défaut
  });
});
