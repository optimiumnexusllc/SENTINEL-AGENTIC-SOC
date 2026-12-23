import { createServer, type Server } from 'node:http';
import { AddressInfo } from 'node:net';
import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { Pool } from 'pg';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { setupOidc, type OidcHarness } from './helpers/oidc-test';

const TENANT = 'a7a7a7a7-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const DER_SEQUENCE = 0x30;
const FAKE_TSR = Buffer.from('3003020100', 'hex'); // réponse DER factice (plomberie testée, pas un vrai jeton)

describe('Horodatage automatique — soumission à la TSA', () => {
  let app: INestApplication;
  let oidc: OidcHarness;
  let tsa: Server;
  let tsaReq: { contentType: string; firstByte: number } = { contentType: '', firstByte: 0 };

  beforeAll(async () => {
    // TSA simulée : capture la requête et renvoie une réponse DER factice.
    tsa = createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on('data', (c: Buffer) => chunks.push(c));
      req.on('end', () => {
        const body = Buffer.concat(chunks);
        tsaReq = { contentType: req.headers['content-type'] ?? '', firstByte: body[0] ?? 0 };
        res.setHeader('Content-Type', 'application/timestamp-reply');
        res.end(FAKE_TSR);
      });
    });
    await new Promise<void>((r) => tsa.listen(0, '127.0.0.1', r));
    const { port } = tsa.address() as AddressInfo;
    process.env.COMPLIANCE_TSA_URL = `http://127.0.0.1:${port}/tsa`;

    oidc = await setupOidc();
    const admin = new Pool({
      host: process.env.PGHOST,
      port: Number(process.env.PGPORT) || undefined,
      database: process.env.PGDATABASE,
      user: process.env.PGADMINUSER || 'postgres',
      password: process.env.PGADMINPASSWORD,
    });
    await admin.query(`ALTER ROLE vigie_app WITH LOGIN PASSWORD 'vigie'`);
    await admin.query('TRUNCATE tenant RESTART IDENTITY CASCADE');
    await admin.query(`INSERT INTO tenant(id, slug, name) VALUES ($1,'tsa-a','A')`, [TENANT]);
    await admin.query(`INSERT INTO tenant_profile(tenant_id, is_manufacturer) VALUES ($1, true)`, [TENANT]);
    await admin.end();

    process.env.PGUSER = 'vigie_app';
    process.env.PGPASSWORD = 'vigie';
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
    await new Promise<void>((r) => tsa.close(() => r()));
    delete process.env.COMPLIANCE_TSA_URL;
  });

  const srv = (): ReturnType<typeof request> => request(app.getHttpServer());
  const bearer = async (): Promise<string> => `Bearer ${await oidc.sign({ sub: 'u', tenant: TENANT, roles: ['admin'] })}`;

  it('soumet la TSQ à la TSA et renvoie le jeton', async () => {
    const res = await srv()
      .get('/v1/compliance/report.tsr')
      .set('Authorization', await bearer())
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      });
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.headers['content-type']).toContain('application/timestamp-reply');
    expect((res.body as Buffer).equals(FAKE_TSR)).toBe(true); // octets de la TSA relayés
    // La TSA a bien reçu une requête d'horodatage DER.
    expect(tsaReq.contentType).toContain('application/timestamp-query');
    expect(tsaReq.firstByte).toBe(DER_SEQUENCE);
  });

  it('dégrade en 503 quand aucune TSA n’est configurée', async () => {
    const saved = process.env.COMPLIANCE_TSA_URL;
    delete process.env.COMPLIANCE_TSA_URL;
    const res = await srv().get('/v1/compliance/report.tsr').set('Authorization', await bearer());
    expect(res.status).toBe(HttpStatus.SERVICE_UNAVAILABLE);
    process.env.COMPLIANCE_TSA_URL = saved;
  });
});
