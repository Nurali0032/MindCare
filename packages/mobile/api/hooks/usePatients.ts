import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../client';
import type { Patient } from '../../types';

export const patientKeys = {
  all: ['patients'] as const,
  detail: (patientId: string) => [...patientKeys.all, patientId] as const,
  listByIds: (patientIds: string[]) =>
    [...patientKeys.all, 'list', ...[...patientIds].sort()] as const,
};

export function usePatient(patientId: string | undefined) {
  return useQuery<Patient, Error>({
    queryKey: patientKeys.detail(patientId ?? ''),
    queryFn: async () => {
      if (!patientId) {
        throw new Error('patientId is required');
      }
      const { data } = await apiClient.get<Patient>(`/patients/${patientId}`);
      return data;
    },
    enabled: patientId !== undefined && patientId.length > 0,
  });
}

export function usePatients(patientIds: string[]) {
  return useQuery<Patient[], Error>({
    queryKey: patientKeys.listByIds(patientIds),
    queryFn: async () => {
      const responses = await Promise.all(
        patientIds.map(async (id) => {
          const { data } = await apiClient.get<Patient>(`/patients/${id}`);
          return data;
        }),
      );
      return responses;
    },
    enabled: patientIds.length > 0,
  });
}
