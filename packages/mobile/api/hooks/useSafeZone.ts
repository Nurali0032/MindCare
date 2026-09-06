import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../client';
import { useAuthStore } from '../../store/useAuthStore';
import i18n from '../../i18n';
import type { SafeZone } from '../../types';

export interface SaveSafeZonePayload {
  patientId: string;
  centerLat: number;
  centerLng: number;
  radiusMeters: number;
  name?: string;
  existing: boolean;
}

export const safeZoneKeys = {
  all: ['safezone'] as const,
  detail: (patientId: string) => ['safezone', patientId] as const,
};

function patientPath(patientId: string): string {
  return useAuthStore.getState().user?.role === 'PATIENT'
    ? '/safezone'
    : `/safezone/${patientId}`;
}

export function useSafeZone(patientId: string | undefined) {
  return useQuery<SafeZone | null, Error>({
    queryKey: safeZoneKeys.detail(patientId ?? ''),
    queryFn: async () => {
      if (!patientId) throw new Error('patientId is required');
      const { data } = await apiClient.get<SafeZone | null>(patientPath(patientId));
      return data;
    },
    enabled: Boolean(patientId),
    // This query backs an editor. App-focus/reconnect refetches must not race
    // with unsaved local center/radius changes while that editor is open.
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
}

export function useSaveSafeZone() {
  const queryClient = useQueryClient();
  return useMutation<SafeZone, Error, SaveSafeZonePayload>({
    mutationFn: async ({ patientId, existing, ...payload }) => {
      const path = patientPath(patientId);
      if (!existing && useAuthStore.getState().user?.role !== 'PATIENT') {
        throw new Error(
          i18n.t('safezone.patient_must_create'),
        );
      }
      const { data } = existing
        ? await apiClient.patch<SafeZone>(path, payload)
        : await apiClient.post<SafeZone>(path, payload);
      return data;
    },
    onSuccess: (zone) => {
      queryClient.setQueryData(safeZoneKeys.detail(zone.patientId), zone);
    },
  });
}

export function useRespondToSoftNotification() {
  return useMutation<
    { response: 'OKAY' | 'NEED_HELP'; escalated: boolean },
    Error,
    { patientId: string; response: 'OKAY' | 'NEED_HELP' }
  >({
    mutationFn: async ({ patientId, response }) => {
      const { data } = await apiClient.post(
        `/safezone/${patientId}/soft-notification-response`,
        { response },
      );
      return data;
    },
  });
}
