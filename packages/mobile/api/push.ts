import { Platform } from 'react-native';
import { apiClient } from './client';

export type PushPlatform = 'ios' | 'android' | 'web';

export interface PushTokenPayload {
  token: string;
  platform: PushPlatform;
}

export async function registerPushTokenOnBackend(
  token: string,
): Promise<void> {
  await apiClient.post<PushTokenPayload, unknown>('/push/tokens', {
    token,
    platform: Platform.OS as PushPlatform,
  });
}
