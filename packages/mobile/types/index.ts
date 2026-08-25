import { LANGUAGES } from '../constants';

export type UserRole = 'PATIENT' | 'FAMILY' | 'DOCTOR';

export type Language = (typeof LANGUAGES)[number];

export type RepeatType = 'ONCE' | 'DAILY' | 'WEEKLY';

export type TaskCategory = 'PILL' | 'WALK' | 'MEAL' | 'OTHER';

export type ActivityEventType =
  | 'TASK_CREATED'
  | 'TASK_DONE'
  | 'TASK_MISSED'
  | 'LOCATION_CHANGED'
  | 'SOS_TRIGGERED'
  | 'REMINDER_SENT';

export interface User {
  id: string;
  name: string;
  phone: string;
  role: UserRole;
  language: Language;
  linkedPatientId?: string;
  linkedPatientIds?: string[];
  avatarUrl?: string;
  createdAt: string;
}

export interface FamilyMember {
  id: string;
  userId: string;
  patientId: string;
  name: string;
  relation: string;
  phone: string;
}

export interface Patient {
  id: string;
  name: string;
  phone?: string;
  birthDate?: string;
  address?: string;
  avatarUrl?: string;
  familyMembers: FamilyMember[];
  createdAt: string;
}

export interface Task {
  id: string;
  patientId: string;
  title: string;
  description?: string;
  category: TaskCategory;
  repeatType: RepeatType;
  scheduledAt: string;
  isDone: boolean;
  doneAt?: string | null;
  createdById: string;
  createdAt: string;
}

export interface Location {
  id: string;
  patientId: string;
  latitude: number;
  longitude: number;
  accuracy?: number | null;
  recordedAt: string;
}

export interface ActivityEvent {
  id: string;
  patientId: string;
  type: ActivityEventType;
  title: string;
  description?: string;
  metadata?: Record<string, string | number | boolean> | null;
  createdAt: string;
}

export interface Paginated<T> {
  items: T[];
  page: number;
  pageSize: number;
  total: number;
  hasMore: boolean;
}

export interface AuthSession {
  user: User;
  accessToken: string;
  refreshToken: string;
}

export interface RefreshedTokens {
  accessToken: string;
  refreshToken: string;
}

export interface CreateTaskPayload {
  patientId: string;
  title: string;
  description?: string;
  category: TaskCategory;
  repeatType: RepeatType;
  scheduledAt: string;
}

export interface ApiErrorBody {
  code?: string;
  message?: string;
}
