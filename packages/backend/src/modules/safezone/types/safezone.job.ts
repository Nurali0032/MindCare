export interface SafeZoneCheckJobData {
  patientId: string;
  latitude: number;
  longitude: number;
  accuracy?: number;
  recordedAt: string; // ISO string
}

export const SAFE_ZONE_CHECK_JOB = 'safezone-check';

export function safeZoneCheckJobId(patientId: string, checkId: string): string {
  return `safezone-check-${patientId}-${checkId}`;
}

export interface SafeZoneEscalationJobData {
  patientId: string;
  /** UUID generated when this specific SafeZone exit begins. */
  incidentId: string;
  exitedAt: string; // ISO string
  /** True when this is the post-Level-1 full-circle escalation check. */
  isLevel2?: boolean;
}

export const SAFE_ZONE_ESCALATION_JOB = 'safezone-escalation';

export function safeZoneEscalationJobId(
  patientId: string,
  incidentId: string,
  isLevel2 = false,
): string {
  return `safezone-escalation-${patientId}-${incidentId}${isLevel2 ? '-lvl2' : ''}`;
}
