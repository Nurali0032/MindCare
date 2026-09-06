import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';

import { unregisterPushTokenOnBackend } from '../api/push';
import { useAuthStore } from '../store/useAuthStore';

/** Clears every local session surface and returns navigation to AuthGate. */
export function useLogout(): () => void {
  const queryClient = useQueryClient();

  return useCallback(() => {
    const { token, logout } = useAuthStore.getState();

    // Capture the token in the request before clearing the store. This call is
    // best-effort and must not delay local logout when the device is offline.
    if (token !== null) {
      void unregisterPushTokenOnBackend(token).catch(() => undefined);
    }

    queryClient.clear();
    logout();
    // `logout()` persists the cleared state; explicitly clear as well so the
    // SecureStore tokens and AsyncStorage profile are removed immediately.
    void Promise.resolve(useAuthStore.persist.clearStorage()).catch(
      () => undefined,
    );
    // RootNavigator now sees `isAuthenticated === false`; the care-event
    // socket hook's cleanup disconnects its active Socket.io connection.
  }, [queryClient]);
}
