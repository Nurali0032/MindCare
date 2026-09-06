import { apiClient } from './client';

export interface PushTokenPayload {
  fcmToken: string;
}

/**
 * Registers the device token with the backend (`PATCH /users/me/fcm-token`)
 * so the user receives push notifications. The previous `/push/tokens`
 * path did not exist on the backend and silently 404'd.
 */
export async function registerPushTokenOnBackend(
  token: string,
): Promise<void> {
  await apiClient.patch<PushTokenPayload, unknown>('/users/me/fcm-token', {
    fcmToken: token,
  });
}

/** Clears the device token on logout so pushes stop for this device. */
export async function unregisterPushTokenOnBackend(
  accessToken?: string,
): Promise<void> {
  await apiClient.delete('/users/me/fcm-token', {
    headers:
      accessToken !== undefined
        ? { Authorization: `Bearer ${accessToken}` }
        : undefined,
  });
}
