import { Injectable, Logger } from '@nestjs/common';
import { ActivityEvent, ActivityType, Prisma, Task } from '@prisma/client';

import { PaginatedResponse, PaginationDto } from '../../common/dto/pagination.dto';
import { almatyDayRange } from '../../common/utils/datetime.util';
import { PrismaService } from '../../prisma/prisma.service';
import { mapPrismaError } from '../../common/utils/prisma-error.util';
import { NotificationsService } from '../notifications/notifications.service';

/** Aggregate counters for a patient's day. */
export interface TodayStats {
  date: string;
  tasksDone: number;
  tasksMissed: number;
  callsMade: number;
  locationUpdates: number;
}

/**
 * Writes and reads the patient activity feed and produces
 * per-day aggregate statistics.
 */
@Injectable()
export class ActivityService {
  private readonly logger = new Logger(ActivityService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationsService: NotificationsService,
  ) {}

  /** Records and fans out the same urgent SOS signal from every trigger path. */
  async triggerSos(
    patientId: string,
    metadata: Record<string, unknown>,
  ): Promise<void> {
    await this.logEvent(
      patientId,
      ActivityType.SOS_TRIGGERED,
      'SOS alert triggered',
      metadata,
    );

    await this.notificationsService.notifyPatientCircle(
      patientId,
      'SOS alert',
      'An emergency SOS was triggered — open MindCare to check on the patient.',
    );
  }

  /**
   * Records an activity event for the patient. Intentionally never
   * throws to the caller — telemetry failures must not break business
   * flows; errors are logged instead.
   *
   * @param patientId - Patient profile id.
   * @param type - Event type.
   * @param description - Human-readable description.
   * @param metadata - Optional structured metadata stored as JSON.
   */
  async logEvent(
    patientId: string,
    type: ActivityType,
    description: string,
    metadata?: Record<string, unknown>,
  ): Promise<ActivityEvent | null> {
    try {
      return await this.prisma.activityEvent.create({
        data: {
          patientId,
          type,
          description,
          ...(metadata !== undefined
            ? { metadata: metadata as Prisma.InputJsonValue }
            : {}),
        },
      });
    } catch (error) {
      this.logger.error(
        `Failed to log activity event (${type}) for patient ${patientId}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return null;
    }
  }

  /**
   * Returns one page of the patient's activity feed, newest events first.
   *
   * Two paging styles:
   * - `cursor` (preferred for infinite scroll): keyset pagination on
   *   `(createdAt, id)` — O(1) at any depth, stable under inserts.
   * - no `cursor`: classic offset pagination with total counts.
   *
   * @param patientId - Patient profile id.
   * @param pagination - Page/limit parameters.
   * @returns Events + pagination metadata (with `nextCursor` in cursor mode).
   */
  async getFeed(
    patientId: string,
    pagination: PaginationDto,
  ): Promise<PaginatedResponse<ActivityEvent>> {
    const where: Prisma.ActivityEventWhereInput = { patientId };
    const orderBy: Prisma.ActivityEventOrderByWithRelationInput[] = [
      { createdAt: 'desc' },
      { id: 'desc' }, // tie-breaker so the cursor order is deterministic
    ];

    if (pagination.cursor) {
      // Cursor mode: anchor on the last seen row and take what follows.
      const items = await this.prisma.activityEvent.findMany({
        where,
        orderBy,
        cursor: { id: pagination.cursor },
        skip: 1,
        take: pagination.limit,
      });

      return {
        items,
        meta: {
          limit: pagination.limit,
          nextCursor:
            items.length === pagination.limit ? items[items.length - 1].id : null,
        },
      };
    }

    const [items, total] = await this.prisma.$transaction([
      this.prisma.activityEvent.findMany({
        where,
        orderBy,
        skip: pagination.skip,
        take: pagination.limit,
      }),
      this.prisma.activityEvent.count({ where }),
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
   * Aggregates the patient's day:
   * - `tasksDone` — tasks completed within the selected day
   * - `tasksMissed` — tasks scheduled that day but still not done
   *   (for "today", only tasks already past their schedule count)
   * - `callsMade` — CALL_MADE activity events
   * - `locationUpdates` — LOCATION_UPDATE activity events
   *
   * @param patientId - Patient profile id.
   * @param date - Optional ISO date (`YYYY-MM-DD`); defaults to today.
   * @returns Counter object for charts/summaries.
   */
  async getTodayStats(patientId: string, date?: string): Promise<TodayStats> {
    // Almaty calendar day (KZ = fixed UTC+5) — server-local time must
    // never influence "today", or stats shift by the hosting TZ offset.
    const { start: startOfDay, end: endOfDay } = almatyDayRange(date);

    // For today, "missed" only counts schedules already in the past.
    const missedCutoff = Date.now() < endOfDay.getTime() ? new Date() : endOfDay;

    try {
      const [tasksDone, tasksMissed, callsMade, locationUpdates] =
        await this.prisma.$transaction([
          this.prisma.task.count({
            where: {
              patientId,
              done: true,
              doneAt: { gte: startOfDay, lt: endOfDay },
            },
          }),
          this.prisma.task.count({
            where: {
              patientId,
              done: false,
              scheduledAt: { gte: startOfDay, lt: missedCutoff },
            },
          }),
          this.prisma.activityEvent.count({
            where: {
              patientId,
              type: ActivityType.CALL_MADE,
              createdAt: { gte: startOfDay, lt: endOfDay },
            },
          }),
          this.prisma.activityEvent.count({
            where: {
              patientId,
              type: ActivityType.LOCATION_UPDATE,
              createdAt: { gte: startOfDay, lt: endOfDay },
            },
          }),
        ]);

      return {
        date: startOfDay.toISOString().slice(0, 10),
        tasksDone,
        tasksMissed,
        callsMade,
        locationUpdates,
      };
    } catch (error) {
      mapPrismaError(error);
      throw error;
    }
  }

  /**
   * Convenience wrapper used by TasksService when logging task lifecycle
   * events with task metadata attached.
   *
   * @param task - The task the event refers to.
   * @param type - Event type.
   * @param extraMetadata - Additional fields merged into metadata.
   */
  async logTaskEvent(
    task: Pick<Task, 'id' | 'patientId' | 'title'>,
    type: ActivityType,
    extraMetadata?: Record<string, unknown>,
  ): Promise<void> {
    await this.logEvent(task.patientId, type, `Task "${task.title}"`, {
      taskId: task.id,
      ...extraMetadata,
    });
  }
}
