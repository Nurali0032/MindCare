import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { WINSTON_MODULE_NEST_PROVIDER } from 'nest-winston';
import helmet from 'helmet';

import { AppModule } from './app.module';

/** Mobile-app and web origins allowed by CORS (comma-separated env). */
const DEFAULT_CORS_ORIGINS = [
  'http://localhost:19006',
  'http://localhost:8081',
  'capacitor://localhost',
];

/**
 * Application bootstrap:
 * - Winston logger wired into the Nest logger
 * - Helmet security headers
 * - CORS for mobile-app origins
 * - Global validation pipe / filters / interceptors (registered in AppModule)
 * - Swagger docs at `/docs` outside production
 * - Graceful shutdown on SIGTERM/SIGINT
 */
async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  const configService = app.get(ConfigService);
  const nodeEnv = configService.get<string>('NODE_ENV', 'development');
  const port = configService.get<number>('PORT', 3000);
  const isProduction = nodeEnv === 'production';

  // ── Logging ───────────────────────────────────────────────
  app.useLogger(app.get(WINSTON_MODULE_NEST_PROVIDER));

  // ── Security headers ──────────────────────────────────────
  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    }),
  );

  // ── CORS (mobile app origins) ─────────────────────────────
  const corsOrigins = (
    configService.get<string>('CORS_ORIGINS') ?? DEFAULT_CORS_ORIGINS.join(',')
  )
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.enableCors({
    origin: corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  });

  // ── Graceful shutdown ─────────────────────────────────────
  app.enableShutdownHooks();

  // ── Swagger (non-production only) ─────────────────────────
  if (!isProduction) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('MindCare KZ API')
      .setDescription(
        'Backend API for MindCare KZ — care coordination platform ' +
          'for patients, family members and doctors. ' +
          'Authenticate via POST /auth/login (OTP) and use the ' +
          'Bearer access token. WebSocket live tracking: ws://host/location.',
      )
      .setVersion('1.0')
      .addServer(`http://localhost:${port}`)
      .addBearerAuth(
        { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        'access-token',
      )
      .addTag('auth')
      .addTag('users')
      .addTag('tasks')
      .addTag('location')
      .addTag('notifications')
      .addTag('activity')
      .addTag('doctor')
      .addTag('analytics')
      .addTag('health')
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup('docs', app, document, {
      swaggerOptions: { persistAuthorization: true },
    });
  }

  await app.listen(port, '0.0.0.0');

  const logger = app.get(WINSTON_MODULE_NEST_PROVIDER);
  logger.log(`MindCare KZ API is running on port ${port} [${nodeEnv}]`);
  if (!isProduction) {
    logger.log(`Swagger docs available at http://localhost:${port}/docs`);
  }
}

// `app.enableShutdownHooks()` handles SIGTERM/SIGINT gracefully:
// it runs app.close(), triggering Prisma disconnect and Bull queue teardown.
void bootstrap();
