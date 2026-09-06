import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../client';
import type { FamilyMember } from '../../types';

interface FamilyMemberResponse {
  id: string;
  patientId?: string;
  userId?: string;
  name?: string | null;
  phone?: string | null;
  relation?: string | null;
  user?: {
    id?: string;
    name?: string | null;
    phone?: string | null;
  } | null;
}

function normalizeFamilyMember(
  member: FamilyMemberResponse,
  patientId: string,
): FamilyMember {
  return {
    id: member.id,
    patientId: member.patientId ?? patientId,
    userId: member.userId ?? member.user?.id ?? '',
    name: member.name ?? member.user?.name ?? '',
    phone: member.phone ?? member.user?.phone ?? '',
    relation: member.relation ?? '',
  };
}

export const familyKeys = {
  all: ['family'] as const,
  byPatient: (patientId: string) => [...familyKeys.all, patientId] as const,
};

export function useFamilyMembers(patientId: string | null | undefined) {
  return useQuery<FamilyMember[], Error>({
    queryKey: familyKeys.byPatient(patientId ?? ''),
    queryFn: async () => {
      if (!patientId) {
        throw new Error('patientId is required');
      }
      const { data } = await apiClient.get<FamilyMemberResponse[]>(
        '/users/my-family',
      );
      return data.map((member) => normalizeFamilyMember(member, patientId));
    },
    enabled: typeof patientId === 'string' && patientId.length > 0,
  });
}
