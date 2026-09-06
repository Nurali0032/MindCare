import { LANGUAGES } from '../constants';

export type UserRole = 'PATIENT' | 'FAMILY' | 'DOCTOR';

export type Language = (typeof LANGUAGES)[number];

/** Matches backend Prisma enum `RepeatType` ('NONE' = one-off task). */
export type RepeatType = 'NONE' | 'DAILY' | 'WEEKLY';

export type Plan = 'free' | 'premium';

export type TaskCategory = 'PILL' | 'WALK' | 'MEAL' | 'OTHER';

export type RiskLevel = 'LOW' | 'MODERATE' | 'HIGH';

export type ConsentStatus = 'PATIENT' | 'GUARDIAN' | 'REVOKED';

export type ActivityEventType =
  | 'TASK_CREATED'
  | 'TASK_DONE'
  | 'TASK_MISSED'
  | 'LOCATION_CHANGED'
  | 'SOS_TRIGGERED'
  | 'REMINDER_SENT'
  | 'ZONE_EXIT'
  | 'ZONE_EXIT_ESCALATED'
  | 'DEVICE_OFFLINE'
  | 'ACKNOWLEDGED_BY_PATIENT';

export interface User {
  id: string;
  name: string;
  phone: string;
  role: UserRole;
  language: Language;
  linkedPatientId?: string;
  linkedPatientIds?: string[];
  /** Freemium plan — gates premium features client-side. */
  plan?: Plan;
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
  riskLevel: RiskLevel;
  consentStatus?: ConsentStatus;
  familyMembers: FamilyMember[];
  createdAt: string;
}

export interface SafeZone {
  id: string;
  patientId: string;
  centerLat: number;
  centerLng: number;
  radiusMeters: number;
  name: string;
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WanderingCounts {
  zoneExit: number;
  zoneExitEscalated: number;
  sosTriggered: number;
  deviceOffline: number;
}

export interface WanderingSummary {
  window: { days: number; from: string; to: string };
  counts: WanderingCounts;
  eventsByWeek: Array<WanderingCounts & { weekStart: string }>;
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
  meta: {
    page?: number;
    limit: number;
    total?: number;
    totalPages?: number;
    nextCursor?: string | null;
  };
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
