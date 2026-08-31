import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import type { User } from '../types';

const SECURE_TOKEN_KEY = 'mindcare-auth-token';
const SECURE_REFRESH_KEY = 'mindcare-auth-refresh';
const ASYNC_USER_KEY = 'mindcare-auth-user';

/**
 * Split storage: tokens are secrets, so they live in `expo-secure-store`
 * (hardware-backed, not readable from a backup/rooted device). The user
 * profile is non-secret PII and is kept in AsyncStorage for fast, plain
 * access. Both are recombined into a single JSON blob for Zustand.
 */
const splitStorage: StateStorage = {
  async getItem(_name): Promise<string | null> {
    const userRaw = await AsyncStorage.getItem(ASYNC_USER_KEY);
    if (!userRaw) {
      return null;
    }
    const token = await SecureStore.getItemAsync(SECURE_TOKEN_KEY);
    const refreshToken = await SecureStore.getItemAsync(SECURE_REFRESH_KEY);
    return JSON.stringify({ user: JSON.parse(userRaw), token, refreshToken });
  },
  async setItem(_name, value): Promise<void> {
    const parsed = JSON.parse(value) as {
      user: User | null;
      token: string | null;
      refreshToken: string | null;
    };
    await AsyncStorage.setItem(
      ASYNC_USER_KEY,
      JSON.stringify({ user: parsed.user }),
    );
    if (parsed.token != null) {
      await SecureStore.setItemAsync(SECURE_TOKEN_KEY, parsed.token);
    }
    if (parsed.refreshToken != null) {
      await SecureStore.setItemAsync(SECURE_REFRESH_KEY, parsed.refreshToken);
    }
  },
  async removeItem(_name): Promise<void> {
    await AsyncStorage.removeItem(ASYNC_USER_KEY);
    await SecureStore.deleteItemAsync(SECURE_TOKEN_KEY);
    await SecureStore.deleteItemAsync(SECURE_REFRESH_KEY);
  },
};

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
      storage: createJSONStorage(() => splitStorage),
      partialize: (state): PersistedAuthState => ({
        user: state.user,
        token: state.token,
        refreshToken: state.refreshToken,
      }),
      onRehydrateStorage:
        () =>
        (state?: AuthState, error?: unknown): void => {
          if (error) {
            console.warn('[Auth] storage rehydration failed:', error);
          }
          // Always unblock the splash screen, even on storage failure —
          // a broken store must never brick the app behind splash.
          state?.setHasHydrated(true);
        },
    },
  ),
);
