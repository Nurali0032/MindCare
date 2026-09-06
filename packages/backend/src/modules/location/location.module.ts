import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';
import { ConfigService } from '@nestjs/config';
import { JwtModule } from '@nestjs/jwt';

import { ActivityModule } from '../activity/activity.module';
import { UsersModule } from '../users/users.module';
import { LocationController } from './location.controller';
import { LocationGateway } from './location.gateway';
import { LocationRetentionCron } from './location-retention.cron';
import { LocationService } from './location.service';

/**
 * Patient tracking module: WebSocket gateway (`/location` namespace)
 * plus REST endpoints for latest/history positions.
 * JwtModule is registered locally so `WsJwtGuard` can verify
 * handshake tokens inside this module's context.
 */
@Module({
  imports: [
    UsersModule,
    ActivityModule,
    BullModule.registerQueue({ name: 'safezone' }),
    JwtModule.registerAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => ({
        secret: configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
      }),
    }),
  ],
  controllers: [LocationController],
  providers: [LocationGateway, LocationService, LocationRetentionCron],
})
export class LocationModule {}
