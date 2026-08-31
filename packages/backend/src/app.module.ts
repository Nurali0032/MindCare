import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { BullModule } from '@nestjs/bull';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { ScheduleModule } from '@nestjs/schedule';
import { WinstonModule } from 'nest-winston';

import { HttpExceptionFilter } from './common/filters/http-exception.filter';
import { LoggingInterceptor } from './common/interceptors/logging.interceptor';
import { TransformInterceptor } from './common/interceptors/transform.interceptor';
import { createValidationPipe } from './common/pipes/validation.pipe';
import { envValidationSchema } from './config/env.validation';
import { buildWinstonLogger } from './logger/winston.config';
import { PrismaModule } from './prisma/prisma.module';
import { AppController } from './app.controller';

import { AuthModule } from './modules/auth/auth.module';
import { UsersModule } from './modules/users/users.module';
import { TasksModule } from './modules/tasks/tasks.module';
import { LocationModule } from './modules/location/location.module';
import { NotificationsModule } from './modules/notifications/notifications.module';
import { ActivityModule } from './modules/activity/activity.module';
import { SafeZoneModule } from './modules/safezone/safezone.module';
import { DoctorModule } from './modules/doctor/doctor.module';
import { AnalyticsModule } from './modules/analytics/analytics.module';

/**
 * Root application module.
 *
 * Global cross-cutting concerns:
 * - `ConfigModule` — validated `.env` via Joi (fails fast on startup)
 * - `BullModule`   — Redis connection for the notifications queue
 * - `ThrottlerGuard` — 10 requests/minute per IP by default
 * - Global pipe / filter / interceptors for uniform validation,
 *   error envelopes and response envelopes
 */
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      validationSchema: envValidationSchema,
      validationOptions: {
        abortEarly: false,
        allowUnknown: true,
      },
    }),

    WinstonModule.forRoot(buildWinstonLogger(process.env.NODE_ENV ?? 'development')),

    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        redis: {
          host: configService.get<string>('REDIS_HOST', 'localhost'),
          port: configService.get<number>('REDIS_PORT', 6379),
          password: configService.get<string>('REDIS_PASSWORD') || undefined,
        },
        defaultJobOptions: {
          removeOnComplete: true,
          attempts: 3,
          backoff: { type: 'exponential', delay: 5_000 },
        },
      }),
    }),

    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => [
        {
          ttl: configService.get<number>('THROTTLE_TTL', 60_000),
          limit: configService.get<number>('THROTTLE_LIMIT', 10),
        },
      ],
    }),

    ScheduleModule.forRoot(),

    // Infrastructure
    PrismaModule,

    // Feature modules
    AuthModule,
    UsersModule,
    TasksModule,
    LocationModule,
    NotificationsModule,
    ActivityModule,
    SafeZoneModule,
    DoctorModule,
    AnalyticsModule,
  ],
  controllers: [AppController],
  providers: [
    // Rate limiting first (outermost guard)
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    // Request validation
    { provide: APP_PIPE, useFactory: createValidationPipe },
    // Uniform success/error envelopes + request logging
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
    { provide: APP_INTERCEPTOR, useClass: LoggingInterceptor },
    { provide: APP_INTERCEPTOR, useClass: TransformInterceptor },
  ],
})
export class AppModule {}
