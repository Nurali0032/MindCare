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
  const granted = await ensureNotificationPermissions();
  if (!granted) {
    return null;
  }
  try {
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
      handler(
        response.notification.request.content.data as Record<string, unknown>,
      );
    },
  );
  return () => {
    subscription.remove();
  };
}

export async function getLastNotificationPayload(): Promise<Record<
  string,
  unknown
> | null> {
  const response = await Notifications.getLastNotificationResponseAsync();
  if (response == null) {
    return null;
  }
  return response.notification.request.content.data as Record<
    string,
    unknown
  >;
}
