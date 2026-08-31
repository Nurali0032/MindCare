import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query';
import { apiClient } from '../client';
import {
  ACTIVITY_PAGE_SIZE,
  ACTIVITY_REFETCH_INTERVAL_MS,
} from '../../constants';
import type { ActivityEvent, Paginated } from '../../types';

export const activityKeys = {
  all: ['activity'] as const,
  feed: (patientId: string, page: number) =>
    [...activityKeys.all, patientId, page] as const,
};

export function useActivityFeed(patientId: string | undefined, page = 1) {
  return useQuery<Paginated<ActivityEvent>, Error>({
    queryKey: activityKeys.feed(patientId ?? '', page),
    queryFn: async () => {
      if (!patientId) {
        throw new Error('patientId is required');
      }
      const { data } = await apiClient.get<Paginated<ActivityEvent>>(
        `/activity/${patientId}`,
        { params: { page, pageSize: ACTIVITY_PAGE_SIZE } },
      );
      return data;
    },
    enabled: patientId !== undefined && patientId.length > 0,
    refetchInterval: ACTIVITY_REFETCH_INTERVAL_MS,
    placeholderData: keepPreviousData,
  });
}

/**
 * Raises an SOS alert for the patient: the backend records it in the
 * activity feed and pushes it to the patient's linked care circle.
 */
export function useTriggerSos() {
  return useMutation({
    mutationFn: async (patientId: string) => {
      const { data } = await apiClient.post<{ triggered: boolean }>(
        `/activity/${patientId}/sos`,
      );
      return data;
    },
  });
}
