import { useQuery } from '@tanstack/react-query';
import { apiClient } from '../client';
import type { Patient } from '../../types';

interface LinkedPatientProfile {
  id: string;
  riskLevel?: Patient['riskLevel'];
  consentStatus?: Patient['consentStatus'];
  createdAt: string;
  user?: { name?: string; phone?: string };
}

interface MeResponse {
  name?: string;
  phone?: string;
  patientProfile?: LinkedPatientProfile | null;
  familyMembers?: Array<{
    status?: string;
    patientId: string;
    patient?: LinkedPatientProfile;
  }>;
}

function toPatient(profile: LinkedPatientProfile): Patient {
  return {
    id: profile.id,
    name: profile.user?.name ?? '',
    phone: profile.user?.phone,
    riskLevel: profile.riskLevel ?? 'LOW',
    consentStatus: profile.consentStatus,
    familyMembers: [],
    createdAt: profile.createdAt,
  };
}

async function fetchApprovedPatients(): Promise<Patient[]> {
  const { data } = await apiClient.get<MeResponse>('/users/me');
  if (data.patientProfile) {
    return [
      toPatient({
        ...data.patientProfile,
        user: { name: data.name, phone: data.phone },
      }),
    ];
  }
  return (data.familyMembers ?? [])
    .filter((link) => link.status === 'APPROVED' && link.patient !== undefined)
    .map((link) => toPatient(link.patient as LinkedPatientProfile));
}

export const patientKeys = {
  all: ['patients'] as const,
  detail: (patientId: string) => [...patientKeys.all, patientId] as const,
  listByIds: (patientIds: string[]) =>
    [...patientKeys.all, 'list', ...[...patientIds].sort()] as const,
};

export function usePatient(patientId: string | null | undefined) {
  return useQuery<Patient, Error>({
    queryKey: patientKeys.detail(patientId ?? ''),
    queryFn: async () => {
      if (!patientId) {
        throw new Error('patientId is required');
      }
      const patients = await fetchApprovedPatients();
      const patient = patients.find((item) => item.id === patientId);
      if (!patient) {
        throw new Error('Patient not found in approved links');
      }
      return patient;
    },
    enabled: typeof patientId === 'string' && patientId.length > 0,
  });
}

export function usePatients(patientIds: string[] | null | undefined) {
  const safePatientIds = Array.isArray(patientIds)
    ? patientIds.filter((id) => typeof id === 'string' && id.length > 0)
    : [];
  return useQuery<Patient[], Error>({
    queryKey: patientKeys.listByIds(safePatientIds),
    queryFn: async () => {
      const patients = await fetchApprovedPatients();
      return patients.filter((patient) => safePatientIds.includes(patient.id));
    },
    enabled: safePatientIds.length > 0,
  });
}
