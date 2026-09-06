import axios, {
  AxiosError,
  type InternalAxiosRequestConfig,
} from 'axios';
import i18n from '../i18n';
import { API_URL, REQUEST_TIMEOUT_MS } from '../constants';
import { useAuthStore } from '../store/useAuthStore';
import type { ApiErrorBody, RefreshedTokens } from '../types';

declare module 'axios' {
  export interface InternalAxiosRequestConfig {
    _retry?: boolean;
  }
}

export const apiClient = axios.create({
  baseURL: API_URL,
  timeout: REQUEST_TIMEOUT_MS,
  headers: {
    'Content-Type': 'application/json',
  },
});

/** Error shape retained after Axios interception so query retry can use status. */
export class ApiRequestError extends Error {
  constructor(
    message: string,
    readonly status?: number,
  ) {
    super(message);
    this.name = 'ApiRequestError';
  }
}

/** Queries may retry transient transport/server failures, never client errors. */
export function isRetryableApiError(error: unknown): boolean {
  return (
    error instanceof ApiRequestError &&
    (error.status === undefined || error.status >= 500)
  );
}

apiClient.interceptors.request.use((config) => {
  const { token } = useAuthStore.getState();
  const isAuthRoute = config.url?.includes('/auth/') === true;
  // Never attach the (possibly expired) access token to auth endpoints
  // — sending it to /auth/refresh can get the refresh rejected and log
  // the user out despite holding a valid refresh token.
  if (token && !isAuthRoute) {
    config.headers.set('Authorization', `Bearer ${token}`);
  }
  return config;
});

let refreshPromise: Promise<string> | null = null;

function refreshAccessToken(refreshToken: string): Promise<string> {
  if (!refreshPromise) {
    refreshPromise = apiClient
      .post<RefreshedTokens>('/auth/refresh', { refreshToken })
      .then(({ data }) => {
        const { user, setAuth } = useAuthStore.getState();
        if (user) {
          setAuth(user, data.accessToken, data.refreshToken);
        }
        return data.accessToken;
      })
      .finally(() => {
        refreshPromise = null;
      });
  }
  return refreshPromise;
}

export function getApiErrorMessage(error: unknown): string {
  if (axios.isAxiosError<ApiErrorBody>(error)) {
    if (!error.response) {
      return i18n.t('errors.network_error');
    }
    if (error.response.status === 401 || error.response.status === 403) {
      return i18n.t('errors.auth_error');
    }
    if (error.response.status === 429) {
      return i18n.t('errors.rate_limited');
    }
    const message = error.response.data?.message;
    return typeof message === 'string' && message.length > 0
      ? message
      : i18n.t('errors.server_error');
  }
  if (
    error instanceof Error &&
    typeof error.message === 'string' &&
    error.message.length > 0
  ) {
    return error.message;
  }
  return i18n.t('errors.server_error');
}

function unwrapEnvelope(body: unknown): unknown {
  if (
    body !== null &&
    typeof body === 'object' &&
    'success' in body &&
    'data' in body
  ) {
    return (body as { data: unknown }).data;
  }
  return body;
}

apiClient.interceptors.response.use(
  (response) => {
    // The backend wraps every success payload as { success, data, timestamp }.
    // Unwrap once here so all hooks can consume the payload directly.
    response.data = unwrapEnvelope(response.data);
    return response;
  },
  async (error: AxiosError<ApiErrorBody>) => {
    const originalRequest = error.config;
    const status = error.response?.status;
    const isAuthRoute =
      originalRequest?.url?.includes('/auth/') === true;

    if (
      status === 401 &&
      originalRequest &&
      !originalRequest._retry &&
      !isAuthRoute
    ) {
      originalRequest._retry = true;
      const { refreshToken } = useAuthStore.getState();
      if (refreshToken) {
        try {
          const accessToken = await refreshAccessToken(refreshToken);
          originalRequest.headers.set(
            'Authorization',
            `Bearer ${accessToken}`,
          );
          return apiClient(originalRequest);
        } catch {
          useAuthStore.getState().logout();
          return Promise.reject(
            new ApiRequestError(i18n.t('errors.auth_error'), 401),
          );
        }
      }
      useAuthStore.getState().logout();
      return Promise.reject(
        new ApiRequestError(i18n.t('errors.auth_error'), 401),
      );
    }

    if (__DEV__) {
      console.warn(
        '[API]',
        (error.config?.method ?? 'get').toUpperCase(),
        error.config?.url ?? '(unknown)',
        error.response?.status ?? 'NO_RESPONSE',
        JSON.stringify(error.response?.data ?? error.message),
      );
    }

    return Promise.reject(
      new ApiRequestError(getApiErrorMessage(error), error.response?.status),
    );
  },
);
