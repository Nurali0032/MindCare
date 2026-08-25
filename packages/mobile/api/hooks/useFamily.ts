import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../client';
import type { FamilyMember } from '../../types';

export const familyKeys = {
  all: ['family'] as const,
  byPatient: (patientId: string) => [...familyKeys.all, patientId] as const,
};

export function useFamilyMembers(patientId: string | undefined) {
  return useQuery<FamilyMember[], Error>({
    queryKey: familyKeys.byPatient(patientId ?? ''),
    queryFn: async () => {
      if (!patientId) {
        throw new Error('patientId is required');
      }
      const { data } = await apiClient.get<FamilyMember[]>(
        '/users/my-family',
      );
      return data;
    },
    enabled: patientId !== undefined && patientId.length > 0,
  });
}
