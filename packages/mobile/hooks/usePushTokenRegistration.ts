import { useEffect } from 'react';
import {
  fetchExpoPushToken,
  setupAndroidNotificationChannel,
} from '../services/notifications';
import { registerPushTokenOnBackend } from '../api/push';

export function usePushTokenRegistration(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    let cancelled = false;

    void (async () => {
      await setupAndroidNotificationChannel();
      const token = await fetchExpoPushToken();
      if (cancelled || token === null) {
        return;
      }
      try {
        await registerPushTokenOnBackend(token);
      } catch {
        return;
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [enabled]);
}
