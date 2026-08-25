import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import type { User } from '../types';

interface AuthState {
  user: User | null;
  token: string | null;
  refreshToken: string | null;
  hasHydrated: boolean;
  setAuth: (user: User, token: string, refreshToken: string) => void;
  logout: () => void;
  updateUser: (patch: Partial<User>) => void;
  setHasHydrated: (value: boolean) => void;
}

interface PersistedAuthState {
  user: User | null;
  token: string | null;
  refreshToken: string | null;
}

export const useAuthStore = create<AuthState>()(
  persist(
    (set) => ({
      user: null,
      token: null,
      refreshToken: null,
      hasHydrated: false,
      setAuth: (user, token, refreshToken) => {
        if (user == null || token == null || refreshToken == null) {
          return;
        }
        set({ user, token, refreshToken });
      },
      logout: () => set({ user: null, token: null, refreshToken: null }),
      updateUser: (patch) =>
        set((state) =>
          state.user ? { user: { ...state.user, ...patch } } : state,
        ),
      setHasHydrated: (value) => set({ hasHydrated: value }),
    }),
    {
      name: 'mindcare-auth',
      storage: createJSONStorage(() => AsyncStorage),
      partialize: (state): PersistedAuthState => ({
        user: state.user,
        token: state.token,
        refreshToken: state.refreshToken,
      }),
      onRehydrateStorage:
        () =>
        (
          state?: AuthState,
          error?: unknown,
        ): void => {
          if (error === undefined || error === null) {
            state?.setHasHydrated(true);
          }
        },
    },
  ),
);
