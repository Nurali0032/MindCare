/** Payload carried by Bull jobs on the `notifications` queue. */
export interface TaskReminderJobData {
  /** Id of the task the reminder is for. */
  taskId: string;
}

/** Name of the single job type processed by NotificationsProcessor. */
export const TASK_REMINDER_JOB = 'task-reminder';

/**
 * Builds the deterministic Bull jobId for a task reminder so that
 * re-scheduling never creates duplicate delayed jobs.
 *
 * @param taskId - Task id.
 * @returns Job id in the form `task-reminder-<taskId>`.
 */
export function taskReminderJobId(taskId: string): string {
  return `task-reminder-${taskId}`;
}
