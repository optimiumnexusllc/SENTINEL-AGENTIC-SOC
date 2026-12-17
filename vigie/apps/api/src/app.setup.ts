import { INestApplication } from '@nestjs/common';
import { AuthGuard } from './auth/auth.guard';
import { ProblemFilter } from './common/problem.filter';
import { TenantSpanInterceptor } from './otel/tenant-span.interceptor';

/** Configuration partagée entre le bootstrap réel (main.ts) et les tests e2e. */
export function configureApp(app: INestApplication): INestApplication {
  app.setGlobalPrefix('v1');
  app.useGlobalGuards(new AuthGuard());
  app.useGlobalInterceptors(new TenantSpanInterceptor());
  app.useGlobalFilters(new ProblemFilter());
  return app;
}
