import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { apiClient } from '../client';
import { patientKeys } from './usePatients';
import type { RiskLevel, WanderingSummary } from '../../types';

export const doctorKeys = {
  summary: (patientId: string, days: number) =>
    ['doctor', 'wandering-summary', patientId, days] as const,
};

export function useWanderingSummary(patientId: string, days = 30) {
  return useQuery<WanderingSummary, Error>({
    queryKey: doctorKeys.summary(patientId, days),
    queryFn: async () => {
      const { data } = await apiClient.get<WanderingSummary>(
        `/doctor/patients/${patientId}/wandering-summary`,
        { params: { days } },
      );
      return data;
    },
    enabled: patientId.length > 0,
  });
}

export function useUpdateRiskLevel() {
  const queryClient = useQueryClient();
  return useMutation<
    { id: string; riskLevel: RiskLevel; updatedAt: string },
    Error,
    { patientId: string; riskLevel: RiskLevel }
  >({
    mutationFn: async ({ patientId, riskLevel }) => {
      const { data } = await apiClient.patch(
        `/doctor/patients/${patientId}/risk-level`,
        { riskLevel },
      );
      return data;
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: patientKeys.all });
    },
  });
}
