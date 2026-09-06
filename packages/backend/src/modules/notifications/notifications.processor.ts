import { Injectable, Logger } from '@nestjs/common';
import { Job } from 'bull';
import { Processor, Process } from '@nestjs/bull';
import { ConsentStatus } from '@prisma/client';

import { ALMATY_TIME_ZONE } from '../../common/utils/datetime.util';
import { PrismaService } from '../../prisma/prisma.service';
import { NotificationsService } from './notifications.service';
import { TASK_REMINDER_JOB, TaskReminderJobData } from './types/task-reminder.job';

/**
 * Consumes jobs from the `notifications` Bull queue.
 */
@Processor('notifications')
@Injectable()
export class NotificationsProcessor {
  private readonly logger = new Logger(NotificationsProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationsService: NotificationsService,
  ) {}

  /**
   * Handles a due task reminder: reloads the task (it may have been
   * completed or deleted since scheduling) and notifies the patient
   * plus every linked family member.
   *
   * @param job - Bull job containing `{ taskId }`.
   */
  @Process(TASK_REMINDER_JOB)
  async handleTaskReminder(job: Job<TaskReminderJobData>): Promise<void> {
    const { taskId } = job.data;
    this.logger.debug(`Processing ${job.id} for task ${taskId}`);

    const task = await this.prisma.task.findUnique({
      where: { id: taskId },
      include: {
        patient: {
          include: {
            user: { select: { id: true } },
            familyMembers: {
              where: { status: 'APPROVED' }, // never notify unapproved linkers
              include: { user: { select: { id: true } } },
            },
          },
        },
      },
    });

    if (!task) {
      this.logger.warn(`Task ${taskId} no longer exists — reminder skipped`);
      return;
    }

    if (task.done) {
      this.logger.log(`Task "${task.title}" already done — reminder skipped`);
      return;
    }
    if (task.patient.consentStatus === ConsentStatus.REVOKED) {
      this.logger.warn(
        `Task reminder for ${taskId} skipped: patient consent has been revoked`,
      );
      return;
    }

    const scheduledTime = task.scheduledAt.toLocaleTimeString('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      timeZone: ALMATY_TIME_ZONE,
    });
    const title = 'Task reminder';
    const body = `"${task.title}" (${task.category.toLowerCase()}) is scheduled for ${scheduledTime}. Don't forget!`;

    const recipients = [
      task.patient.user.id,
      ...task.patient.familyMembers.map((member) => member.user.id),
    ];

    // De-duplicate in case the patient is also linked as family.
    await Promise.all(
      [...new Set(recipients)].map((userId) =>
        this.notificationsService.sendPush(userId, title, body),
      ),
    );

    // Mark as sent so the cron safety-net never re-sends the same reminder.
    await this.prisma.task
      .update({ where: { id: taskId }, data: { reminderSentAt: new Date() } })
      .catch(() => undefined);

    this.logger.log(
      `Reminder sent to ${recipients.length} recipient(s) for task ${taskId}`,
    );
  }
}
