import { HttpStatus, INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureApp } from '../src/app.setup';
import { setupOidc, type OidcHarness, AUDIENCE } from './helpers/oidc-test';

const TENANT = '11111111-1111-1111-1111-111111111111';

// /me ne touche pas la base : ces tests prouvent la garde OIDC sans PostgreSQL.
describe('AuthGuard OIDC (RS256 + JWKS)', () => {
  let app: INestApplication;
  let oidc: OidcHarness;

  beforeAll(async () => {
    oidc = await setupOidc();
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = configureApp(moduleRef.createNestApplication());
    await app.init();
  });

  afterAll(async () => {
    await app?.close();
  });

  it('accepte un jeton RS256 valide et expose le tenant', async () => {
    const jwt = await oidc.sign({ sub: 'alice', tenant: TENANT, roles: ['admin'] });
    const res = await request(app.getHttpServer()).get('/v1/me').set('Authorization', `Bearer ${jwt}`);
    expect(res.status).toBe(HttpStatus.OK);
    expect(res.body.tenant).toBe(TENANT);
    expect(res.body.roles).toContain('admin');
  });

  it('rejette une signature faite avec une clé hors JWKS', async () => {
    const jwt = await oidc.sign({ sub: 'alice', tenant: TENANT }, { wrongKey: true });
    const res = await request(app.getHttpServer()).get('/v1/me').set('Authorization', `Bearer ${jwt}`);
    expect(res.status).toBe(HttpStatus.UNAUTHORIZED);
    expect(res.headers['content-type']).toContain('application/problem+json');
  });

  it('rejette un émetteur (issuer) inattendu', async () => {
    const jwt = await oidc.sign({ sub: 'alice', tenant: TENANT }, { issuer: 'https://evil.test/realms/x' });
    const res = await request(app.getHttpServer()).get('/v1/me').set('Authorization', `Bearer ${jwt}`);
    expect(res.status).toBe(HttpStatus.UNAUTHORIZED);
  });

  it('rejette une audience inattendue', async () => {
    const jwt = await oidc.sign({ sub: 'alice', tenant: TENANT }, { audience: 'autre-api' });
    const res = await request(app.getHttpServer()).get('/v1/me').set('Authorization', `Bearer ${jwt}`);
    expect(res.status).toBe(HttpStatus.UNAUTHORIZED);
    expect(AUDIENCE).toBe('vigie-api');
  });

  it('rejette un jeton expiré', async () => {
    const jwt = await oidc.sign({ sub: 'alice', tenant: TENANT }, { expired: true });
    const res = await request(app.getHttpServer()).get('/v1/me').set('Authorization', `Bearer ${jwt}`);
    expect(res.status).toBe(HttpStatus.UNAUTHORIZED);
  });

  it('rejette un jeton absent', async () => {
    const res = await request(app.getHttpServer()).get('/v1/me');
    expect(res.status).toBe(HttpStatus.UNAUTHORIZED);
  });
});
