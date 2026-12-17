import type { ExecutionContext } from '@nestjs/common';
import { context, trace } from '@opentelemetry/api';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import {
  BasicTracerProvider,
  InMemorySpanExporter,
  SimpleSpanProcessor,
  type ReadableSpan,
} from '@opentelemetry/sdk-trace-base';
import { lastValueFrom, of } from 'rxjs';
import { TenantSpanInterceptor } from '../src/otel/tenant-span.interceptor';
import { buildOtelSdk } from '../src/otel/otel';

const TENANT = 'tenant-xyz';
const ROLES = ['analyst', 'responder'];
const EXPECTED_ROLE_COUNT = 2;
const HANDLER_RESULT = 'ok';

// Fabrique un ExecutionContext minimal portant (ou non) req.auth.
function ctxWith(auth?: unknown): ExecutionContext {
  const req = auth ? { auth } : {};
  return { switchToHttp: () => ({ getRequest: () => req }) } as unknown as ExecutionContext;
}

const handler = { handle: () => of(HANDLER_RESULT) };

describe('Observabilité OTel', () => {
  let exporter: InMemorySpanExporter;
  let provider: BasicTracerProvider;
  const interceptor = new TenantSpanInterceptor();

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    exporter = new InMemorySpanExporter();
    provider = new BasicTracerProvider({ spanProcessors: [new SimpleSpanProcessor(exporter)] });
    trace.setGlobalTracerProvider(provider);
  });

  afterAll(async () => {
    await provider.shutdown();
    context.disable();
    trace.disable(); // évite toute fuite d'état global vers les autres suites
  });

  beforeEach(() => exporter.reset());

  async function runInSpan(exec: ExecutionContext): Promise<ReadableSpan> {
    const span = provider.getTracer('test').startSpan('request');
    await context.with(trace.setSpan(context.active(), span), async () => {
      const result = await lastValueFrom(interceptor.intercept(exec, handler));
      expect(result).toBe(HANDLER_RESULT); // l'intercepteur ne perturbe pas la réponse
    });
    span.end();
    return exporter.getFinishedSpans()[0];
  }

  it('attache tenant_id et role_count à la trace de la requête', async () => {
    const span = await runInSpan(ctxWith({ sub: 'u1', tenant: TENANT, roles: ROLES }));
    expect(span.attributes['vigie.tenant_id']).toBe(TENANT);
    expect(span.attributes['vigie.role_count']).toBe(EXPECTED_ROLE_COUNT);
  });

  it('ne divulgue jamais le jeton ni les noms de rôles', async () => {
    const span = await runInSpan(ctxWith({ sub: 'u1', tenant: TENANT, roles: ROLES }));
    const serialized = JSON.stringify(span.attributes);
    expect(serialized).not.toContain('analyst'); // seul le NOMBRE de rôles est posé
    expect(serialized).not.toContain('responder');
  });

  it('ne pose aucun attribut tenant sans authentification (pas de plantage)', async () => {
    const span = await runInSpan(ctxWith(undefined));
    expect(span.attributes['vigie.tenant_id']).toBeUndefined();
  });

  it('ne plante pas hors de tout span actif', async () => {
    const result = await lastValueFrom(
      interceptor.intercept(ctxWith({ sub: 'u1', tenant: TENANT, roles: ROLES }), handler),
    );
    expect(result).toBe(HANDLER_RESULT);
  });

  it('le SDK de production se construit (traces + métriques + instrumentations)', async () => {
    const sdk = buildOtelSdk();
    expect(sdk).toBeDefined();
    sdk.start();
    await sdk.shutdown();
  });
});
