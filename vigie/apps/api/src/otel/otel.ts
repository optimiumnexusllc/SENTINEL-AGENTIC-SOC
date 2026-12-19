import { NodeSDK } from '@opentelemetry/sdk-node';
import { Resource } from '@opentelemetry/resources';
import { ATTR_SERVICE_NAME, ATTR_SERVICE_VERSION } from '@opentelemetry/semantic-conventions';
import { OTLPTraceExporter } from '@opentelemetry/exporter-trace-otlp-http';
import { OTLPMetricExporter } from '@opentelemetry/exporter-metrics-otlp-http';
import { OTLPLogExporter } from '@opentelemetry/exporter-logs-otlp-http';
import { PeriodicExportingMetricReader } from '@opentelemetry/sdk-metrics';
import { BatchLogRecordProcessor } from '@opentelemetry/sdk-logs';
import { HttpInstrumentation } from '@opentelemetry/instrumentation-http';
import { ExpressInstrumentation } from '@opentelemetry/instrumentation-express';
import { NestInstrumentation } from '@opentelemetry/instrumentation-nestjs-core';
import { PgInstrumentation } from '@opentelemetry/instrumentation-pg';

/**
 * Observabilité OpenTelemetry de l'API (CLAUDE.md : « tout service émet
 * traces/métriques/logs OTel »). Traces et métriques sont exportées en OTLP/HTTP
 * vers le collecteur désigné par OTEL_EXPORTER_OTLP_ENDPOINT. Les destinations
 * (Tempo/Prometheus/Loki) relèvent du déploiement, pas du code.
 *
 * Auto-instrumentation : HTTP entrant/sortant, Express, NestJS et PostgreSQL
 * (pg) — chaque requête, chaque appel au service regtimer et chaque requête SQL
 * sont tracés. Les attributs propres au tenant sont posés par
 * TenantSpanInterceptor (jamais de PII, jamais le jeton).
 */
const SERVICE_NAME = 'vigie-api';
const SERVICE_VERSION = '0.1.0';
const METRIC_EXPORT_INTERVAL_MS = 15_000;

export function buildOtelSdk(): NodeSDK {
  return new NodeSDK({
    resource: new Resource({
      [ATTR_SERVICE_NAME]: SERVICE_NAME,
      [ATTR_SERVICE_VERSION]: SERVICE_VERSION,
    }),
    traceExporter: new OTLPTraceExporter(),
    metricReader: new PeriodicExportingMetricReader({
      exporter: new OTLPMetricExporter(),
      exportIntervalMillis: METRIC_EXPORT_INTERVAL_MS,
    }),
    // Logs applicatifs émis en OTLP, corrélés aux traces (le contexte de span
    // actif est attaché automatiquement). Pont NestJS -> OTel : otel-logger.ts.
    logRecordProcessors: [new BatchLogRecordProcessor(new OTLPLogExporter())],
    instrumentations: [
      new HttpInstrumentation(),
      new ExpressInstrumentation(),
      new NestInstrumentation(),
      new PgInstrumentation(),
    ],
  });
}

let sdk: NodeSDK | undefined;

/**
 * Démarre l'observabilité une seule fois, au plus tôt (avant NestFactory) pour
 * que l'auto-instrumentation patche les modules avant leur premier usage.
 * Neutralisable par OTEL_SDK_DISABLED=true (CI/tests qui n'exportent pas).
 */
export function startOtel(): void {
  if (sdk) return;
  if (process.env.OTEL_SDK_DISABLED === 'true') return;
  sdk = buildOtelSdk();
  sdk.start();
}
