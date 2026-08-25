import { Module } from '@nestjs/common';
import { UsersModule } from '../users/users.module';
import { ActivityModule } from '../activity/activity.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { TasksController } from './tasks.controller';
import { TasksReminderCron } from './tasks-reminder.cron';
import { TasksService } from './tasks.service';

/**
 * Care-task feature module. Depends on notifications (reminders),
 * activity (feed events) and users (access control).
 */
@Module({
  imports: [UsersModule, ActivityModule, NotificationsModule],
  controllers: [TasksController],
  providers: [TasksService, TasksReminderCron],
})
export class TasksModule {}
