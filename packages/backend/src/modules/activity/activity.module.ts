import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { ActivityController } from './activity.controller';
import { ActivityService } from './activity.service';

/**
 * Patient activity feed module. `ActivityService` is exported so
 * the tasks and location modules can log lifecycle events.
 */
@Module({
  imports: [UsersModule, NotificationsModule],
  controllers: [ActivityController],
  providers: [ActivityService],
  exports: [ActivityService],
})
export class ActivityModule {}
