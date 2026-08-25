import { useEffect, useMemo, useRef } from 'react';
import { useTranslation } from 'react-i18next';
import * as Notifications from 'expo-notifications';
import {
  NOTIFICATION_CHANNEL_TASKS,
  REMINDER_LEAD_MINUTES,
  REMINDER_MAX_SCHEDULED,
} from '../constants';
import { ensureNotificationPermissions } from '../services/notifications';
import type { Task } from '../types';

const MS_PER_MINUTE = 60000;

interface ReminderInput {
  identifier: string;
  date: Date;
  title: string;
}

function pickUpcomingReminders(tasks: Task[]): ReminderInput[] {
  const now = Date.now();
  return tasks
    .filter((task) => !task.isDone)
    .map((task) => {
      const scheduledAt = new Date(task.scheduledAt);
      const leadDate = new Date(
        scheduledAt.getTime() - REMINDER_LEAD_MINUTES * MS_PER_MINUTE,
      );
      return {
        id: task.id,
        date: leadDate.getTime() > now ? leadDate : scheduledAt,
        title: task.title,
      };
    })
    .filter((reminder) => reminder.date.getTime() > now)
    .sort((a, b) => a.date.getTime() - b.date.getTime())
    .slice(0, REMINDER_MAX_SCHEDULED)
    .map((reminder) => ({
      identifier: `task-${reminder.id}-${reminder.date.getTime()}`,
      date: reminder.date,
      title: reminder.title,
    }));
}

export function useTaskReminderScheduler(tasks: Task[] | undefined): void {
  const { t } = useTranslation();
  const scheduledIdsRef = useRef<string[]>([]);
  const tasksRef = useRef<Task[] | undefined>(tasks);
  const translationRef = useRef(t);
  tasksRef.current = tasks;
  translationRef.current = t;

  const tasksSignature = useMemo(
    () =>
      (tasks ?? [])
        .map((task) => `${task.id}:${task.isDone ? '1' : '0'}:${task.scheduledAt}`)
        .join('|'),
    [tasks],
  );

  useEffect(() => {
    let cancelled = false;
    const previousIds = scheduledIdsRef.current;

    void (async () => {
      await Promise.all(
        previousIds.map((id) =>
          Notifications.cancelScheduledNotificationAsync(id).catch(
            () => undefined,
          ),
        ),
      );
      scheduledIdsRef.current = [];

      const currentTasks = tasksRef.current;
      if (cancelled || currentTasks === undefined || currentTasks.length === 0) {
        return;
      }

      const permitted = await ensureNotificationPermissions();
      if (cancelled || !permitted) {
        return;
      }

      const upcoming = pickUpcomingReminders(currentTasks);
      const scheduledIds: string[] = [];
      for (const reminder of upcoming) {
        const request: Notifications.NotificationRequestInput = {
          identifier: reminder.identifier,
          content: {
            title: translationRef.current('app_name'),
            body: translationRef.current('notifications.task_reminder', {
              title: reminder.title,
            }),
            data: { route: 'Patient', screen: 'Home' },
            sound: true,
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes.DATE,
            date: reminder.date,
            channelId: NOTIFICATION_CHANNEL_TASKS,
          },
        };
        try {
          await Notifications.scheduleNotificationAsync(request);
          scheduledIds.push(reminder.identifier);
        } catch {
          break;
        }
      }

      if (cancelled) {
        void Promise.all(
          scheduledIds.map((id) =>
            Notifications.cancelScheduledNotificationAsync(id).catch(
              () => undefined,
            ),
          ),
        );
        return;
      }
      scheduledIdsRef.current = scheduledIds;
    })();

    return () => {
      cancelled = true;
    };
  }, [tasksSignature]);
}
