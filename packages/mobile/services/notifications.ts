import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import Constants from 'expo-constants';
import { COLORS, NOTIFICATION_CHANNEL_TASKS } from '../constants';

const VIBRATION_PATTERN = [250, 250, 250, 250] as const;

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

export interface NotificationDataPayload {
  route?: string;
  screen?: string;
}

export type CareNotificationType =
  'SAFEZONE_SOFT_CHECK' | 'ZONE_EXIT' | 'ZONE_EXIT_ESCALATED' | 'DEVICE_OFFLINE';

export interface CareNotificationPayload extends Record<string, unknown> {
  type?: CareNotificationType;
  patientId?: string;
  patientName?: string;
  exitedAt?: string;
  timestamp?: string;
  title?: string;
  body?: string;
}

function normalizeNotificationPayload(
  data: Record<string, unknown>,
  title?: string | null,
  body?: string | null,
): CareNotificationPayload {
  const rawType = data.type ?? data.eventType;
  let type: CareNotificationType | undefined;
  if (
    rawType === 'SAFEZONE_SOFT_CHECK' ||
    rawType === 'ZONE_EXIT' ||
    rawType === 'ZONE_EXIT_ESCALATED' ||
    rawType === 'DEVICE_OFFLINE'
  ) {
    type = rawType;
  } else if (title === 'Everything okay?') {
    type = 'SAFEZONE_SOFT_CHECK';
  } else if (title === 'SafeZone Escalation') {
    type = 'ZONE_EXIT_ESCALATED';
  } else if (title === 'SafeZone Exit') {
    type = 'ZONE_EXIT';
  } else if (title === 'Device Offline') {
    type = 'DEVICE_OFFLINE';
  }

  return {
    ...data,
    ...(type ? { type } : {}),
    ...(title ? { title } : {}),
    ...(body ? { body } : {}),
    timestamp:
      typeof data.timestamp === 'string' ? data.timestamp : new Date().toISOString(),
  };
}

export async function ensureNotificationPermissions(): Promise<boolean> {
  const existing = await Notifications.getPermissionsAsync();
  if (existing.granted) {
    return true;
  }
  if (!existing.canAskAgain) {
    return false;
  }
  const requested = await Notifications.requestPermissionsAsync();
  return requested.granted;
}

export async function setupAndroidNotificationChannel(): Promise<void> {
  if (Platform.OS !== 'android') {
    return;
  }
  await Notifications.setNotificationChannelAsync(NOTIFICATION_CHANNEL_TASKS, {
    name: NOTIFICATION_CHANNEL_TASKS,
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [...VIBRATION_PATTERN],
    lightColor: COLORS.accent,
  });
}

interface EasExtraConfig {
  eas?: {
    projectId?: string;
  };
}

export async function fetchExpoPushToken(): Promise<string | null> {
  try {
    const granted = await ensureNotificationPermissions();
    if (!granted) {
      return null;
    }
    const extra = Constants.expoConfig?.extra as EasExtraConfig | undefined;
    const projectId = extra?.eas?.projectId;
    const { data } = await Notifications.getExpoPushTokenAsync(
      projectId !== undefined ? { projectId } : {},
    );
    return data;
  } catch {
    return null;
  }
}

export function addNotificationTapListener(
  handler: (data: Record<string, unknown>) => void,
): () => void {
  const subscription = Notifications.addNotificationResponseReceivedListener(
    (response) => {
      const content = response.notification.request.content;
      handler(
        normalizeNotificationPayload(
          content.data as Record<string, unknown>,
          content.title,
          content.body,
        ),
      );
    },
  );
  return () => {
    subscription.remove();
  };
}

/** Handles foreground pushes through the same route used for notification taps. */
export function addNotificationReceivedListener(
  handler: (data: CareNotificationPayload) => void,
): () => void {
  const subscription = Notifications.addNotificationReceivedListener((notification) => {
    const content = notification.request.content;
    handler(
      normalizeNotificationPayload(
        content.data as Record<string, unknown>,
        content.title,
        content.body,
      ),
    );
  });
  return () => subscription.remove();
}

/** Socket events feed the exact same normalized notification dispatcher. */
export function normalizeCareSocketPayload(
  type: CareNotificationType,
  data: Record<string, unknown>,
): CareNotificationPayload {
  return normalizeNotificationPayload({ ...data, type });
}

export async function getLastNotificationPayload(): Promise<Record<
  string,
  unknown
> | null> {
  const response = await Notifications.getLastNotificationResponseAsync();
  if (response == null) {
    return null;
  }
  const content = response.notification.request.content;
  return normalizeNotificationPayload(
    content.data as Record<string, unknown>,
    content.title,
    content.body,
  );
}
