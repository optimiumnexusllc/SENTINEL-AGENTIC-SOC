import { INestApplication } from '@nestjs/common';
import { AuthGuard } from './auth/auth.guard';
import { ProblemFilter } from './common/problem.filter';

/** Configuration partagée entre le bootstrap réel (main.ts) et les tests e2e. */
export function configureApp(app: INestApplication): INestApplication {
  app.setGlobalPrefix('v1');
  app.useGlobalGuards(new AuthGuard());
  app.useGlobalFilters(new ProblemFilter());
  return app;
}
