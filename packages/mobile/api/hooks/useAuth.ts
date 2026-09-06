import axios from 'axios';
import { useMutation } from '@tanstack/react-query';
import { apiClient, getApiErrorMessage } from '../client';
import {
  normalizeAuthUser,
  useAuthStore,
} from '../../store/useAuthStore';
import i18n from '../../i18n';
import type {
  AuthSession,
  Language,
  RefreshedTokens,
  User,
  UserRole,
} from '../../types';

export interface LoginCredentials {
  phone: string;
  otp: string;
}

export interface RegisterCredentials {
  name: string;
  phone: string;
  role: UserRole;
  language: Language;
}

const OTP_REQUEST_ENDPOINT = '/auth/otp';

function toAppError(error: unknown): Error {
  return new Error(getApiErrorMessage(error));
}

type RawUserPayload = Omit<Partial<User>, 'linkedPatientId' | 'linkedPatientIds'> & {
  linkedPatientId?: string | null;
  linkedPatientIds?: Array<string | null> | null;
};

interface RawAuthPayload {
  user?: RawUserPayload | null;
  accessToken?: string | null;
  refreshToken?: string | null;
  access_token?: string | null;
  refresh_token?: string | null;
}

async function resolveAuthSession(rawBody: unknown): Promise<AuthSession> {
  if (rawBody === null || typeof rawBody !== 'object') {
    throw new Error(i18n.t('errors.auth_error'));
  }
  const raw = rawBody as RawAuthPayload;
  const accessToken = raw.accessToken ?? raw.access_token;
  const refreshToken = raw.refreshToken ?? raw.refresh_token ?? '';
  if (typeof accessToken !== 'string' || accessToken.length === 0) {
    throw new Error(i18n.t('errors.auth_error'));
  }

  let profile = raw.user ?? undefined;
  // Login/register payloads come from toSafeUser() which lacks
  // linkedPatientId/Ids — refetch /users/me for the complete profile.
  if (
    profile === undefined ||
    typeof profile.id !== 'string' ||
    (profile.linkedPatientId === undefined &&
      profile.linkedPatientIds === undefined)
  ) {
    const { data } = await apiClient.get<RawUserPayload>('/users/me', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    profile =
      profile === undefined ? data : { ...profile, ...data };
  }
  if (
    profile === undefined ||
    typeof profile.id !== 'string' ||
    profile.id.length === 0
  ) {
    throw new Error(i18n.t('errors.server_error'));
  }

  const linkedPatientIds = Array.isArray(profile.linkedPatientIds)
    ? profile.linkedPatientIds.filter(
        (id): id is string => typeof id === 'string' && id.length > 0,
      )
    : [];
  const linkedPatientId =
    typeof profile.linkedPatientId === 'string' &&
    profile.linkedPatientId.length > 0
      ? profile.linkedPatientId
      : linkedPatientIds[0];
  const user = normalizeAuthUser({
    id: profile.id,
    name: profile.name ?? '',
    phone: profile.phone ?? '',
    role: profile.role ?? 'PATIENT',
    language: profile.language ?? (i18n.language as Language),
    linkedPatientId,
    linkedPatientIds,
    avatarUrl: profile.avatarUrl,
    createdAt: profile.createdAt ?? new Date().toISOString(),
  });

  return { user, accessToken, refreshToken };
}

export function useLogin() {
  return useMutation<AuthSession, Error, LoginCredentials>({
    mutationFn: async (credentials) => {
      try {
        const { data } = await apiClient.post('/auth/login', credentials);
        return await resolveAuthSession(data);
      } catch (error) {
        throw toAppError(error);
      }
    },
    onSuccess: (session) => {
      useAuthStore
        .getState()
        .setAuth(session.user, session.accessToken, session.refreshToken);
      void i18n.changeLanguage(session.user.language);
    },
  });
}

export function useRegister() {
  return useMutation<AuthSession, Error, RegisterCredentials>({
    mutationFn: async (payload) => {
      try {
        const { data } = await apiClient.post('/auth/register', payload);
        return await resolveAuthSession(data);
      } catch (error) {
        if (axios.isAxiosError(error) && error.response?.status === 409) {
          throw new Error(i18n.t('errors.phone_exists'));
        }
        throw toAppError(error);
      }
    },
    onSuccess: (session) => {
      useAuthStore
        .getState()
        .setAuth(session.user, session.accessToken, session.refreshToken);
      void i18n.changeLanguage(session.user.language);
    },
  });
}

export function useRefreshToken() {
  return useMutation<RefreshedTokens, Error, void>({
    mutationFn: async () => {
      const { refreshToken } = useAuthStore.getState();
      if (!refreshToken) {
        throw new Error('Missing refresh token');
      }
      try {
        const { data } = await apiClient.post<RefreshedTokens>(
          '/auth/refresh',
          { refreshToken },
        );
        return data;
      } catch (error) {
        throw toAppError(error);
      }
    },
    onSuccess: ({ accessToken, refreshToken }) => {
      const { user, setAuth } = useAuthStore.getState();
      if (user) {
        setAuth(user, accessToken, refreshToken);
      }
    },
    onError: () => {
      useAuthStore.getState().logout();
    },
  });
}

export function useSendOtp() {
  return useMutation<void, Error, string>({
    mutationFn: async (phone) => {
      try {
        await apiClient.post(OTP_REQUEST_ENDPOINT, { phone });
      } catch (error) {
        throw toAppError(error);
      }
    },
  });
}
