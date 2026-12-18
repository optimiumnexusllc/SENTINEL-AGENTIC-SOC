import { INestApplication } from '@nestjs/common';
import { AuthGuard } from './auth/auth.guard';
import { ProblemFilter } from './common/problem.filter';
import { TenantSpanInterceptor } from './otel/tenant-span.interceptor';

/** Configuration partagée entre le bootstrap réel (main.ts) et les tests e2e. */
export function configureApp(app: INestApplication): INestApplication {
  // Les sondes de santé restent à la racine (/healthz, /readyz), hors /v1.
  app.setGlobalPrefix('v1', { exclude: ['healthz', 'readyz'] });
  app.useGlobalGuards(new AuthGuard());
  app.useGlobalInterceptors(new TenantSpanInterceptor());
  app.useGlobalFilters(new ProblemFilter());
  return app;
}
