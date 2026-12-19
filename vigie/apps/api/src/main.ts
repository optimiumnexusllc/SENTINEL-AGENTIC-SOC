import 'reflect-metadata';
// Doit précéder tout import applicatif : démarre l'auto-instrumentation OTel
// avant le chargement de NestJS/pg (voir otel/instrumentation.ts).
import './otel/instrumentation';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';
import { OtelLogger } from './otel/otel-logger';

const DEFAULT_PORT = 3000;

async function bootstrap(): Promise<void> {
  // bufferLogs : les logs de démarrage passent aussi par le pont OTel.
  const app = await NestFactory.create(AppModule, { bufferLogs: true });
  app.useLogger(new OtelLogger());
  configureApp(app);
  await app.listen(Number(process.env.PORT) || DEFAULT_PORT);
}

void bootstrap();
