import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma, RepeatType, Role, Task } from '@prisma/client';
import { AuthenticatedUser } from '../../common/interfaces/auth.interface';
import { almatyDayRange } from '../../common/utils/datetime.util';
import { mapPrismaError } from '../../common/utils/prisma-error.util';
import { PrismaService } from '../../prisma/prisma.service';
import { ActivityService } from '../activity/activity.service';
import { NotificationsService } from '../notifications/notifications.service';
import { UsersService } from '../users/users.service';
import { CreateTaskDto } from './dto/create-task.dto';
import { FindTasksQueryDto } from './dto/find-tasks-query.dto';
import { UpdateTaskDto } from './dto/update-task.dto';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Window scanned by the reminder cron safety net. */
const CRON_LOOKAHEAD_MINUTES = 5;

/** Lightweight task projection returned by the cron safety net. */
interface DueTask {
  id: string;
  title: string;
  scheduledAt: Date;
  patientId: string;
}

/**
 * Care-task management: CRUD with ownership checks, completion
 * with recurrence roll-over, Bull reminders and activity logging.
 */
@Injectable()
export class TasksService {
  private readonly logger = new Logger(TasksService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notificationsService: NotificationsService,
    private readonly activityService: ActivityService,
    private readonly usersService: UsersService,
  ) {}

  /**
   * Lists tasks for a patient ordered by `scheduledAt` ascending.
   *
   * @param user - Authenticated principal (access is verified).
   * @param patientId - Patient profile id.
   * @param query - Optional date / done / category filters.
   * @returns Matching tasks.
   * @throws NotFoundException when the patient does not exist.
   * @throws ForbiddenException when access is not allowed.
   */
  async findByPatient(
    user: AuthenticatedUser,
    patientId: string,
    query: FindTasksQueryDto,
  ): Promise<Task[]> {
    await this.usersService.assertPatientAccess(user, patientId);

    const scheduledAtRange = this.almatyDayRangeAsFilter(query.date);

    return this.prisma.task.findMany({
      where: {
        patientId,
        ...(query.done !== undefined ? { done: query.done } : {}),
        ...(query.category !== undefined ? { category: query.category } : {}),
        ...(scheduledAtRange ? { scheduledAt: scheduledAtRange } : {}),
      },
      orderBy: { scheduledAt: 'asc' },
    });
  }

  /**
   * Creates a task for a patient, queues a 15-minutes-before reminder
   * and records a TASK_CREATED activity event.
   *
   * @param dto - Task payload.
   * @param user - Authenticated creator.
   * @returns The created task.
   * @throws NotFoundException when the patient does not exist.
   * @throws ForbiddenException when a FAMILY user is not linked to the patient.
   */
  async create(dto: CreateTaskDto, user: AuthenticatedUser): Promise<Task> {
    await this.usersService.assertPatientAccess(user, dto.patientId);

    try {
      const task = await this.prisma.task.create({
        data: {
          title: dto.title.trim(),
          category: dto.category,
          scheduledAt: new Date(dto.scheduledAt),
          repeat: dto.repeatType, // API name `repeatType` → DB column `repeat`
          patientId: dto.patientId,
          createdById: user.id,
        },
      });

      await this.notificationsService.scheduleTaskReminder(task);
      await this.activityService.logEvent(
        task.patientId,
        'TASK_CREATED',
        `New task "${task.title}" scheduled`,
        { taskId: task.id, category: task.category },
      );

      return task;
    } catch (error) {
      mapPrismaError(error, { P2025: 'Patient not found' });
      throw error;
    }
  }

  /**
   * Updates an editable task. Only the creator, linked family members
   * or doctors may update. Reschedules the Bull reminder when
   * `scheduledAt` changes.
   *
   * @param id - Task id.
   * @param dto - Partial task fields.
   * @param userId - Authenticated editor id.
   * @returns The updated task.
   * @throws NotFoundException when the task does not exist.
   * @throws ForbiddenException when the user may not edit it.
   */
  async update(id: string, dto: UpdateTaskDto, userId: string): Promise<Task> {
    const existing = await this.getTaskOrThrow(id);

    if (existing.done) {
      // Completed tasks are historical records — edit nothing, delete instead.
      throw new ConflictException('Completed tasks cannot be modified');
    }

    await this.assertCanManage(existing, userId);

    try {
      const updated = await this.prisma.task.update({
        where: { id },
        data: {
          ...(dto.title !== undefined ? { title: dto.title.trim() } : {}),
          ...(dto.category !== undefined ? { category: dto.category } : {}),
          ...(dto.repeatType !== undefined ? { repeat: dto.repeatType } : {}),
          ...(dto.scheduledAt !== undefined
            ? { scheduledAt: new Date(dto.scheduledAt) }
            : {}),
        },
      });

      if (
        dto.scheduledAt !== undefined &&
        updated.scheduledAt.getTime() !== existing.scheduledAt.getTime()
      ) {
        await this.notificationsService.cancelTaskReminder(id);
        await this.notificationsService.scheduleTaskReminder(updated);
      }

      await this.activityService.logEvent(
        updated.patientId,
        'TASK_UPDATED',
        `Task "${updated.title}" was updated`,
        { taskId: updated.id },
      );

      return updated;
    } catch (error) {
      mapPrismaError(error, { P2025: 'Task not found' });
      throw error;
    }
  }

  /**
   * Marks a task as done. For repeating tasks (DAILY/WEEKLY) the next
   * occurrence is created automatically inside one transaction and its
   * reminder is queued after commit. Records a TASK_DONE activity event.
   *
   * @param id - Task id.
   * @param userId - Authenticated PATIENT user id (owner of the profile).
   * @returns The completed task.
   * @throws NotFoundException when the task does not exist.
   * @throws ForbiddenException when the user does not own the patient profile.
   * @throws ConflictException when the task is already done.
   */
  async markDone(id: string, userId: string): Promise<Task> {
    const existing = await this.getTaskOrThrow(id);

    if (existing.done) {
      throw new ConflictException('Task is already marked as done');
    }

    const patient = await this.prisma.patient.findUnique({
      where: { id: existing.patientId },
      select: { userId: true },
    });

    if (!patient || patient.userId !== userId) {
      throw new ForbiddenException('You can only complete your own tasks');
    }

    const { completed, nextOccurrence } = await this.prisma.$transaction(
      async (tx): Promise<{ completed: Task; nextOccurrence: Task | null }> => {
        const completed = await tx.task.update({
          where: { id },
          data: { done: true, doneAt: new Date() },
        });

        let nextOccurrence: Task | null = null;

        if (existing.repeat !== RepeatType.NONE) {
          const intervalDays = existing.repeat === RepeatType.DAILY ? 1 : 7; // WEEKLY

          nextOccurrence = await tx.task.create({
            data: {
              title: existing.title,
              category: existing.category,
              scheduledAt: new Date(
                existing.scheduledAt.getTime() + intervalDays * DAY_MS,
              ),
              repeat: existing.repeat,
              patientId: existing.patientId,
              createdById: existing.createdById,
            },
          });
        }

        return { completed, nextOccurrence };
      },
    );

    if (nextOccurrence) {
      await this.notificationsService.scheduleTaskReminder(nextOccurrence);
    }

    await this.activityService.logEvent(
      existing.patientId,
      'TASK_DONE',
      `Completed "${existing.title}"`,
      {
        taskId: id,
        ...(nextOccurrence ? { nextTaskId: nextOccurrence.id } : {}),
      },
    );

    this.logger.log(`Task ${id} marked done by user ${userId}`);
    return completed;
  }

  /**
   * Hard-deletes a task after an ownership check and cancels any
   * pending Bull reminder jobs. Records a TASK_DELETED activity event.
   *
   * @param id - Task id.
   * @param userId - Authenticated editor id.
   * @throws NotFoundException when the task does not exist.
   * @throws ForbiddenException when the user may not delete it.
   */
  async delete(id: string, userId: string): Promise<void> {
    const existing = await this.getTaskOrThrow(id);
    await this.assertCanManage(existing, userId);

    await this.notificationsService.cancelTaskReminder(id);

    try {
      await this.prisma.task.delete({ where: { id } });
    } catch (error) {
      mapPrismaError(error, { P2025: 'Task not found' });
      throw error;
    }

    await this.activityService.logEvent(
      existing.patientId,
      'TASK_DELETED',
      `Task "${existing.title}" was removed`,
      { taskId: id },
    );
  }

  /**
   * Cron safety net: returns unfinished tasks due within the next
   * five minutes so the scheduler can enqueue last-chance reminders.
   * Deterministic Bull jobIds prevent duplicates with pre-scheduled jobs.
   *
   * @return Tasks due soon (id, title, patientId, scheduledAt).
   */
  async getDueTasksForCron(): Promise<DueTask[]> {
    const now = Date.now();
    const until = new Date(now + CRON_LOOKAHEAD_MINUTES * 60_000);

    return this.prisma.task.findMany({
      where: {
        done: false,
        reminderSentAt: null, // already-reminded tasks are skipped
        scheduledAt: { gte: new Date(now), lte: until },
      },
      select: {
        id: true,
        title: true,
        scheduledAt: true,
        patientId: true,
      },
    });
  }

  /**
   * Loads a task by id or throws a 404.
   *
   * @param id - Task id.
   * @throws NotFoundException when missing.
   */
  private async getTaskOrThrow(id: string): Promise<Task> {
    const task = await this.prisma.task.findUnique({ where: { id } });
    if (!task) {
      throw new NotFoundException('Task not found');
    }
    return task;
  }

  /**
   * Verifies the user may modify/delete the task:
   * creator, linked family member (approved link only) or doctor.
   *
   * @param task - Target task.
   * @param userId - Authenticated user id.
   * @throws ForbiddenException when not allowed.
   */
  private async assertCanManage(task: Task, userId: string): Promise<void> {
    if (task.createdById === userId) return;

    const link = await this.prisma.familyMember.findFirst({
      where: {
        userId,
        patientId: task.patientId,
        status: 'APPROVED',
      },
      select: { id: true },
    });
    if (link) return;

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { role: true },
    });
    if (user?.role === Role.DOCTOR) return;

    throw new ForbiddenException(
      'Only the creator, linked family members or doctors can manage this task',
    );
  }

  /**
   * Converts an optional ISO date into a Prisma range covering that
   * Almaty calendar day (Kazakhstan = fixed UTC+5, no DST).
   *
   * @param date - Optional `YYYY-MM-DD` string.
   * @returns `{ gte, lt }` range or undefined when no date given.
   */
  private almatyDayRangeAsFilter(date?: string): Prisma.DateTimeFilter | undefined {
    if (!date) return undefined;

    const { start, end } = almatyDayRange(date);
    return { gte: start, lt: end };
  }
}
