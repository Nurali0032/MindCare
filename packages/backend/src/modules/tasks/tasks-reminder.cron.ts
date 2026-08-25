import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';

import { NotificationsService } from '../notifications/notifications.service';
import { TasksService } from './tasks.service';

/**
 * Safety-net scheduler running every minute: any unfinished task due
 * within the next 5 minutes gets a reminder enqueued. Deterministic
 * Bull jobIds (`task-reminder-<taskId>`) make this idempotent with
 * the reminders scheduled at task-creation time.
 */
@Injectable()
export class TasksReminderCron {
  private readonly logger = new Logger(TasksReminderCron.name);

  constructor(
    private readonly tasksService: TasksService,
    private readonly notificationsService: NotificationsService,
  ) {}

  /**
   * Every minute: fetch due tasks and enqueue immediate reminders.
   * Failures are logged but never crash the process.
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async handleDueTasks(): Promise<void> {
    try {
      const dueTasks = await this.tasksService.getDueTasksForCron();

      if (dueTasks.length === 0) {
        return;
      }

      await this.notificationsService.enqueueDueReminders(dueTasks);
      this.logger.log(`Reminder cron enqueued ${dueTasks.length} due task(s)`);
    } catch (error) {
      this.logger.error(
        `Reminder cron failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
