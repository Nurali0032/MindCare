import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bull';

import { UsersModule } from '../users/users.module';
import { ActivityModule } from '../activity/activity.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { SafeZoneController } from './safezone.controller';
import { SafeZoneService } from './safezone.service';
import { SafeZoneProcessor } from './safezone.processor';
import { OfflineDetectionCron } from './offline-detection.cron';

@Module({
  imports: [
    UsersModule,
    ActivityModule,
    NotificationsModule,
    BullModule.registerQueue({ name: 'safezone' }),
  ],
  controllers: [SafeZoneController],
  providers: [SafeZoneService, SafeZoneProcessor, OfflineDetectionCron],
  exports: [SafeZoneService],
})
export class SafeZoneModule {}