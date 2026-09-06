import type { NavigatorScreenParams } from '@react-navigation/native';
import type { CareNotificationType } from '../services/notifications';

export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
};

export type PatientTabParamList = {
  Home: undefined;
  Contacts: undefined;
  Settings: undefined;
};

export type FamilyTabParamList = {
  Dashboard: undefined;
  Tasks: undefined;
  Settings: undefined;
};

export type RootStackParamList = {
  Auth: NavigatorScreenParams<AuthStackParamList>;
  Patient: NavigatorScreenParams<PatientTabParamList>;
  Family: NavigatorScreenParams<FamilyTabParamList>;
  Doctor: undefined;
  PatientSoftCheck: { patientId: string; exitedAt?: string };
  CaregiverAlert: {
    patientId: string;
    patientName?: string;
    eventType: Exclude<CareNotificationType, 'SAFEZONE_SOFT_CHECK'>;
    timestamp?: string;
  };
  SafeZoneSetup: { patientId: string };
  DoctorPatientSummary: { patientId: string; patientName: string };
};
