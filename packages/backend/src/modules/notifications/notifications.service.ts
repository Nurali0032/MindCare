import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { InjectQueue } from '@nestjs/bull';
import type { Queue } from 'bull';
import * as admin from 'firebase-admin';
import { LinkStatus, Notification, Prisma } from '@prisma/client';

import { PaginationDto, PaginatedResponse } from '../../common/dto/pagination.dto';
import { PrismaService } from '../../prisma/prisma.service';
import {
  TASK_REMINDER_JOB,
  taskReminderJobId,
  TaskReminderJobData,
} from './types/task-reminder.job';

/** Minimal task shape required to schedule a reminder. */
export interface SchedulableTask {
  id: string;
  title: string;
  scheduledAt: Date;
}

/** Optional structured payload delivered with an inbox/push notification. */
export interface PushNotificationOptions {
  metadata?: Record<string, unknown>;
}

/** Lead time before `scheduledAt` at which the reminder fires. */
const REMINDER_LEAD_MINUTES = 15;

/**
 * Notification delivery: Bull-scheduled task reminders,
 * push notifications (Firebase in production, Winston log in dev)
 * and the persisted notification inbox.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);
  private firebaseMessaging: admin.messaging.Messaging | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    @InjectQueue('notifications')
    private readonly notificationsQueue: Queue<TaskReminderJobData>,
  ) {}

  /**
   * Queues a push reminder for the task, scheduled to fire
   * 15 minutes before `task.scheduledAt`.
   *
   * @param task - Task to remind about.
   */
  async scheduleTaskReminder(task: SchedulableTask): Promise<void> {
    const remindAt = task.scheduledAt.getTime() - REMINDER_LEAD_MINUTES * 60_000;
    let delayMs = remindAt - Date.now();

    if (delayMs <= 0) {
      if (task.scheduledAt.getTime() <= Date.now()) {
        this.logger.debug(
          `Reminder for task ${task.id} skipped — scheduled time already passed`,
        );
        return;
      }
      // Task is inside the 15-minute lead window (e.g. created 10 minutes
      // ahead): the cron safety net only covers the last 5 minutes, so
      // without this the reminder would never fire at all.
      delayMs = 0;
      this.logger.debug(
        `Task ${task.id} starts within ${REMINDER_LEAD_MINUTES} min — reminder will fire immediately`,
      );
    }

    // Re-arm the reminder: clear any previous "sent" marker so a reschedule
    // (or a recurring next occurrence) can be reminded again.
    await this.prisma.task
      .update({ where: { id: task.id }, data: { reminderSentAt: null } })
      .catch(() => undefined);

    await this.notificationsQueue.add(
      TASK_REMINDER_JOB,
      { taskId: task.id },
      {
        delay: delayMs,
        jobId: taskReminderJobId(task.id),
        removeOnComplete: true,
        removeOnFail: 50,
        attempts: 3,
        backoff: { type: 'exponential', delay: 5_000 },
      },
    );

    this.logger.log(
      `Task reminder queued for ${new Date(remindAt).toISOString()} (task ${task.id})`,
    );
  }

  /**
   * Immediately enqueues reminders for tasks that are due within
   * the next few minutes (safety net driven by the cron scheduler).
   * Deterministic jobIds prevent duplicates with pre-scheduled jobs.
   *
   * @param tasks - Tasks due now.
   */
  async enqueueDueReminders(tasks: SchedulableTask[]): Promise<void> {
    for (const task of tasks) {
      await this.notificationsQueue.add(
        TASK_REMINDER_JOB,
        { taskId: task.id },
        {
          delay: 0,
          jobId: taskReminderJobId(task.id),
          removeOnComplete: true,
          attempts: 3,
        },
      );
    }
  }

  /**
   * Removes any pending reminder jobs for the given task
   * (used when a task is deleted or rescheduled).
   *
   * @param taskId - Task id whose reminders should be dropped.
   */
  async cancelTaskReminder(taskId: string): Promise<void> {
    await this.notificationsQueue.removeJobs(taskReminderJobId(taskId));
  }

  /**
   * Delivers a push notification to the user and persists it in the inbox.
   *
   * - Development: message is logged via Winston.
   * - Production: sent through Firebase Cloud Messaging (topic `user-<id>`).
   *
   * @param userId - Recipient user id.
   * @param title - Push title.
   * @param body - Push body text.
   */
  async sendPush(
    userId: string,
    title: string,
    body: string,
    options: PushNotificationOptions = {},
  ): Promise<void> {
    let notification: Notification;
    try {
      notification = await this.prisma.notification.create({
        data: {
          userId,
          title,
          body,
          ...(options.metadata !== undefined
            ? { metadata: options.metadata as Prisma.InputJsonValue }
            : {}),
        },
      });
    } catch (error) {
      this.logger.error(
        `Failed to persist notification for user ${userId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return;
    }

    if (this.isProduction()) {
      try {
        const messaging = this.getFirebaseMessaging();
        await messaging.send({
          topic: `user-${userId}`,
          notification: { title, body },
          data: {
            notificationId: notification.id,
            ...this.toFirebaseData(options.metadata),
          },
        });
      } catch (error) {
        this.logger.error(
          `FCM delivery failed for user ${userId}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      }
    } else {
      this.logger.log(`[PUSH] → user=${userId} :: "${title}" — ${body}`);
    }
  }

  /**
   * Marks a single notification as read. Scoped by userId so users
   * cannot modify each other's inbox.
   *
   * @param notificationId - Notification id.
   * @param userId - Owner of the notification.
   * @throws NotFoundException when no such notification exists for the user.
   */
  async markRead(notificationId: string, userId: string): Promise<void> {
    const result = await this.prisma.notification.updateMany({
      where: { id: notificationId, userId },
      data: { read: true },
    });

    if (result.count === 0) {
      throw new NotFoundException('Notification not found');
    }
  }

  /** Marks every notification of the user as read. */
  async markAllRead(userId: string): Promise<void> {
    await this.prisma.notification.updateMany({
      where: { userId, read: false },
      data: { read: true },
    });
  }

  /**
   * Returns one page of the user's notification inbox,
   * newest first, with total counts for pagination UI.
   *
   * @param userId - Inbox owner id.
   * @param pagination - Page/limit parameters.
   * @returns Items + pagination metadata.
   */
  async getUserNotifications(
    userId: string,
    pagination: PaginationDto,
  ): Promise<PaginatedResponse<Notification>> {
    const where: Prisma.NotificationWhereInput = { userId };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where,
        orderBy: { sentAt: 'desc' },
        skip: pagination.skip,
        take: pagination.limit,
      }),
      this.prisma.notification.count({ where }),
    ]);

    return {
      items,
      meta: {
        page: pagination.page,
        limit: pagination.limit,
        total,
        totalPages: Math.max(Math.ceil(total / pagination.limit), 1),
      },
    };
  }

  /**
   * Lazily initializes and returns the Firebase Admin Messaging client.
   * Credentials are read from FIREBASE_SERVICE_ACCOUNT_BASE64.
   *
   * @throws Error when Firebase is not configured.
   */
  private getFirebaseMessaging(): admin.messaging.Messaging {
    if (this.firebaseMessaging) {
      return this.firebaseMessaging;
    }

    const base64 = this.configService.get<string>('FIREBASE_SERVICE_ACCOUNT_BASE64');
    if (!base64) {
      throw new Error('FIREBASE_SERVICE_ACCOUNT_BASE64 is not configured');
    }

    const serviceAccount = JSON.parse(
      Buffer.from(base64, 'base64').toString('utf8'),
    ) as admin.ServiceAccount;

    const app =
      admin.apps.length > 0 && admin.app()
        ? admin.app()
        : admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });

    this.firebaseMessaging = app.messaging();
    return this.firebaseMessaging;
  }

  /** @returns True when running with NODE_ENV=production. */
  private isProduction(): boolean {
    return this.configService.get<string>('NODE_ENV') === 'production';
  }

  /** Firebase data values must be strings; JSON keeps action payloads intact. */
  private toFirebaseData(metadata?: Record<string, unknown>): Record<string, string> {
    if (!metadata) {
      return {};
    }

    return Object.fromEntries(
      Object.entries(metadata).map(([key, value]) => [
        key,
        typeof value === 'string' ? value : JSON.stringify(value),
      ]),
    );
  }

  /**
   * Notifies every carer (linked family members + doctors, APPROVED) of a
   * patient about an urgent event such as an SOS trigger. Each recipient
   * receives an inbox notification and a push (Firebase in production,
   * Winston log in dev). Failures for one recipient never block the others.
   *
   * @param patientId - Patient profile id whose circle should be alerted.
   * @param title - Alert title.
   * @param body - Alert body text.
   */
  async notifyPatientCircle(
    patientId: string,
    title: string,
    body: string,
  ): Promise<void> {
    const links = await this.prisma.familyMember.findMany({
      where: { patientId, status: LinkStatus.APPROVED },
      select: { userId: true },
    });

    for (const link of links) {
      await this.sendPush(link.userId, title, body).catch((error) => {
        this.logger.error(
          `Failed to alert user ${link.userId} for SOS of patient ${patientId}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      });
    }
  }
}
