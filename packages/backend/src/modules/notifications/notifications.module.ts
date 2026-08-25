import { BullModule } from '@nestjs/bull';
import { Module } from '@nestjs/common';

import { NotificationsController } from './notifications.controller';
import { NotificationsProcessor } from './notifications.processor';
import { NotificationsService } from './notifications.service';

/**
 * Notifications feature module backed by the `notifications` Bull queue.
 * `NotificationsService` is exported so the tasks module can schedule
 * task reminders.
 */
@Module({
  imports: [BullModule.registerQueue({ name: 'notifications' })],
  controllers: [NotificationsController],
  providers: [NotificationsProcessor, NotificationsService],
  exports: [NotificationsService],
})
export class NotificationsModule {}
