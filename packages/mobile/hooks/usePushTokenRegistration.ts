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
      try {
        await setupAndroidNotificationChannel();
        const token = await fetchExpoPushToken();
        if (cancelled || token === null) {
          return;
        }
        await registerPushTokenOnBackend(token);
      } catch {
        // Push is best-effort (and remote push tokens are unavailable in
        // Expo Go on recent SDKs). It must never block auth or navigation.
        return;
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [enabled]);
}
