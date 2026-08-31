export interface SafeZoneCheckJobData {
  patientId: string;
  latitude: number;
  longitude: number;
  accuracy?: number;
  recordedAt: string; // ISO string
}

export const SAFE_ZONE_CHECK_JOB = 'safezone-check';

export function safeZoneCheckJobId(patientId: string): string {
  return `safezone-check-${patientId}`;
}

export interface SafeZoneEscalationJobData {
  patientId: string;
  exitedAt: string; // ISO string
  /** True when this is the post-Level-1 full-circle escalation check. */
  isLevel2?: boolean;
}

export const SAFE_ZONE_ESCALATION_JOB = 'safezone-escalation';

export function safeZoneEscalationJobId(patientId: string): string {
  return `safezone-escalation-${patientId}`;
}
