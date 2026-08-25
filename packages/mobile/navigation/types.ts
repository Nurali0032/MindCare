import type { NavigatorScreenParams } from '@react-navigation/native';

export type AuthStackParamList = {
  Login: undefined;
  Register: undefined;
};

export type PatientTabParamList = {
  Home: undefined;
  Contacts: undefined;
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
};
