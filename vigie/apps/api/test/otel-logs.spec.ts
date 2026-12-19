import { ConsoleLogger } from '@nestjs/common';
import { context, trace } from '@opentelemetry/api';
import { logs } from '@opentelemetry/api-logs';
import { AsyncLocalStorageContextManager } from '@opentelemetry/context-async-hooks';
import { BasicTracerProvider } from '@opentelemetry/sdk-trace-base';
import {
  InMemoryLogRecordExporter,
  LoggerProvider,
  SimpleLogRecordProcessor,
  type ReadableLogRecord,
} from '@opentelemetry/sdk-logs';
import { OtelLogger } from '../src/otel/otel-logger';

const CONTEXT = 'Bootstrap';
const SAMPLE_COUNT = 3;

describe('Logs OpenTelemetry (pont NestJS)', () => {
  let exporter: InMemoryLogRecordExporter;
  let provider: LoggerProvider;
  let tracers: BasicTracerProvider;
  let logger: OtelLogger;

  beforeAll(() => {
    context.setGlobalContextManager(new AsyncLocalStorageContextManager().enable());
    tracers = new BasicTracerProvider();
    trace.setGlobalTracerProvider(tracers);
    exporter = new InMemoryLogRecordExporter();
    provider = new LoggerProvider();
    provider.addLogRecordProcessor(new SimpleLogRecordProcessor(exporter));
    logs.setGlobalLoggerProvider(provider);
    // Console muette : on ne teste que le volet OTel.
    const silent = new ConsoleLogger();
    silent.setLogLevels([]);
    logger = new OtelLogger(silent);
  });

  afterAll(async () => {
    await provider.shutdown();
    await tracers.shutdown();
    context.disable();
    trace.disable();
  });

  beforeEach(() => exporter.reset());

  async function records(): Promise<ReadableLogRecord[]> {
    await provider.forceFlush();
    return exporter.getFinishedLogRecords();
  }

  it('émet un enregistrement INFO avec le corps et le contexte Nest', async () => {
    logger.log('application démarrée', CONTEXT);
    const [r] = await records();
    expect(r.body).toBe('application démarrée');
    expect(r.severityText).toBe('INFO');
    expect(r.attributes['nest.context']).toBe(CONTEXT);
  });

  it('mappe chaque niveau vers la bonne sévérité OTel', async () => {
    logger.error('boom');
    logger.warn('attention');
    logger.debug('détail');
    logger.verbose('trace fine');
    const levels = (await records()).map((r) => r.severityText);
    expect(levels).toEqual(['ERROR', 'WARN', 'DEBUG', 'TRACE']);
  });

  it('sérialise un corps non textuel', async () => {
    logger.log({ event: 'ingest', count: SAMPLE_COUNT });
    const [r] = await records();
    expect(r.body).toContain('ingest');
  });

  it('corrèle le log à la trace active (même trace_id)', async () => {
    const span = tracers.getTracer('test').startSpan('request');
    await context.with(trace.setSpan(context.active(), span), async () => {
      logger.log('dans la requête', CONTEXT);
    });
    span.end();
    const [r] = await records();
    expect(r.spanContext?.traceId).toBe(span.spanContext().traceId);
  });
});
