import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import type { User } from '../types';

const SECURE_TOKEN_KEY = 'mindcare-auth-token';
const SECURE_REFRESH_KEY = 'mindcare-auth-refresh';
const ASYNC_USER_KEY = 'mindcare-auth-user';

type PersistedEnvelope = {
  state?: Partial<PersistedAuthState>;
  version?: number;
};

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/** Normalizes nullable link fields returned by `/users/me` into mobile-safe values. */
export function normalizeAuthUser(user: User): User {
  const raw = user as User & {
    linkedPatientId?: unknown;
    linkedPatientIds?: unknown;
  };
  const linkedPatientIds = Array.isArray(raw.linkedPatientIds)
    ? raw.linkedPatientIds.filter(isNonEmptyString)
    : [];
  const linkedPatientId = isNonEmptyString(raw.linkedPatientId)
    ? raw.linkedPatientId
    : linkedPatientIds[0];

  return {
    ...user,
    linkedPatientId,
    linkedPatientIds,
  };
}

function parseStoredUser(value: string): User | null {
  try {
    const parsed = JSON.parse(value) as unknown;
    // Older builds accidentally persisted `{ user: User }` instead of `User`.
    const candidate =
      parsed !== null &&
      typeof parsed === 'object' &&
      'user' in parsed
        ? (parsed as { user?: unknown }).user
        : parsed;
    if (
      candidate === null ||
      typeof candidate !== 'object' ||
      !isNonEmptyString((candidate as { id?: unknown }).id)
    ) {
      return null;
    }
    return normalizeAuthUser(candidate as User);
  } catch {
    return null;
  }
}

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
    const user = parseStoredUser(userRaw);
    const token = await SecureStore.getItemAsync(SECURE_TOKEN_KEY);
    const refreshToken = await SecureStore.getItemAsync(SECURE_REFRESH_KEY);
    if (user === null || !isNonEmptyString(token)) {
      return null;
    }
    return JSON.stringify({
      state: {
        user,
        token,
        refreshToken: isNonEmptyString(refreshToken) ? refreshToken : null,
      },
      version: 0,
    });
  },
  async setItem(_name, value): Promise<void> {
    const parsed = JSON.parse(value) as PersistedEnvelope;
    const state = parsed.state ?? (parsed as Partial<PersistedAuthState>);
    const user = state.user ? normalizeAuthUser(state.user) : null;

    if (user) {
      await AsyncStorage.setItem(ASYNC_USER_KEY, JSON.stringify(user));
    } else {
      await AsyncStorage.removeItem(ASYNC_USER_KEY);
    }
    if (isNonEmptyString(state.token)) {
      await SecureStore.setItemAsync(SECURE_TOKEN_KEY, state.token);
    } else {
      await SecureStore.deleteItemAsync(SECURE_TOKEN_KEY);
    }
    if (isNonEmptyString(state.refreshToken)) {
      await SecureStore.setItemAsync(SECURE_REFRESH_KEY, state.refreshToken);
    } else {
      await SecureStore.deleteItemAsync(SECURE_REFRESH_KEY);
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
        set({ user: normalizeAuthUser(user), token, refreshToken });
      },
      logout: () => set({ user: null, token: null, refreshToken: null }),
      updateUser: (patch) =>
        set((state) =>
          state.user
            ? { user: normalizeAuthUser({ ...state.user, ...patch }) }
            : state,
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
