import { ConsoleLogger, LoggerService } from '@nestjs/common';
import { logs, SeverityNumber } from '@opentelemetry/api-logs';

/**
 * Pont du logger NestJS vers les logs OpenTelemetry (dernier volet de la triade
 * traces/métriques/logs, CLAUDE.md). Chaque log applicatif est :
 *   - émis en enregistrement OTel (exporté en OTLP, corrélé à la trace courante
 *     — le contexte de span actif est attaché automatiquement) ;
 *   - ET écrit sur la console (lisibilité humaine), via ConsoleLogger.
 *
 * Si l'OTel est désactivé (tests), `logs.getLogger` renvoie un logger no-op :
 * aucun effet, aucune erreur.
 */
const INSTRUMENTATION_NAME = 'vigie-api';

const SEVERITY: Record<string, { number: SeverityNumber; text: string }> = {
  log: { number: SeverityNumber.INFO, text: 'INFO' },
  error: { number: SeverityNumber.ERROR, text: 'ERROR' },
  warn: { number: SeverityNumber.WARN, text: 'WARN' },
  debug: { number: SeverityNumber.DEBUG, text: 'DEBUG' },
  verbose: { number: SeverityNumber.TRACE, text: 'TRACE' },
};

export class OtelLogger implements LoggerService {
  constructor(private readonly console: ConsoleLogger = new ConsoleLogger()) {}

  private emit(level: keyof typeof SEVERITY, message: unknown, context?: string): void {
    const sev = SEVERITY[level];
    const attributes: Record<string, string> = {};
    if (context) attributes['nest.context'] = context;
    logs.getLogger(INSTRUMENTATION_NAME).emit({
      severityNumber: sev.number,
      severityText: sev.text,
      body: typeof message === 'string' ? message : JSON.stringify(message),
      attributes,
    });
  }

  log(message: unknown, context?: string): void {
    this.emit('log', message, context);
    this.console.log(message as string, context as string);
  }

  error(message: unknown, stackOrContext?: string, context?: string): void {
    this.emit('error', message, context ?? stackOrContext);
    this.console.error(message as string, stackOrContext as string, context as string);
  }

  warn(message: unknown, context?: string): void {
    this.emit('warn', message, context);
    this.console.warn(message as string, context as string);
  }

  debug(message: unknown, context?: string): void {
    this.emit('debug', message, context);
    this.console.debug(message as string, context as string);
  }

  verbose(message: unknown, context?: string): void {
    this.emit('verbose', message, context);
    this.console.verbose(message as string, context as string);
  }
}
