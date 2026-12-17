import 'reflect-metadata';
// Doit précéder tout import applicatif : démarre l'auto-instrumentation OTel
// avant le chargement de NestJS/pg (voir otel/instrumentation.ts).
import './otel/instrumentation';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { configureApp } from './app.setup';

const DEFAULT_PORT = 3000;

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  configureApp(app);
  await app.listen(Number(process.env.PORT) || DEFAULT_PORT);
}

void bootstrap();
