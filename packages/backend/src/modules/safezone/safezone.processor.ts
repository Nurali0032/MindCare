import { Injectable, Logger } from '@nestjs/common';
import { Job, JobOptions } from 'bull';
import { Processor, Process, InjectQueue } from '@nestjs/bull';
import type { Queue } from 'bull';
import { ConsentStatus, SafeZoneState } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import { SafeZoneService, haversineDistance, isInsideZone } from './safezone.service';
import { ActivityService } from '../activity/activity.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  SafeZoneCheckJobData,
  SAFE_ZONE_CHECK_JOB,
  safeZoneCheckJobId,
  SafeZoneEscalationJobData,
  SAFE_ZONE_ESCALATION_JOB,
  safeZoneEscalationJobId,
} from './types/safezone.job';

/**
 * Thresholds for the state machine (configurable via env later).
 */
const SUSTAINED_EXIT_MINUTES = 5;      // Level 1 delay: must be outside for this long
const ESCALATION_DELAY_MINUTES = 15;   // Level 2 delay after Level 1 if no ack
const NIGHT_START_HOUR = 22;           // 22:00
const NIGHT_END_HOUR = 6;              // 06:00
const NIGHT_ESCALATION_DELAY_MINUTES = 2; // Night mode: escalate almost immediately

/**
 * Consumes jobs from the `safezone` Bull queue.
 * Evaluates geofence on location pings and manages the INSIDE -> EXITED -> ESCALATED state machine.
 */
@Processor('safezone')
@Injectable()
export class SafeZoneProcessor {
  private readonly logger = new Logger(SafeZoneProcessor.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly safeZoneService: SafeZoneService,
    private readonly activityService: ActivityService,
    private readonly notificationsService: NotificationsService,
    @InjectQueue('safezone') private readonly safeZoneQueue: Queue,
  ) {}

  /**
   * Handles a location ping: evaluates geofence and advances the state machine.
   * Idempotent via deterministic jobId per patient (latest ping wins).
   */
  @Process(SAFE_ZONE_CHECK_JOB)
  async handleSafeZoneCheck(job: Job<SafeZoneCheckJobData>): Promise<void> {
    const { patientId, latitude, longitude, recordedAt } = job.data;
    this.logger.debug(`Evaluating SafeZone for patient ${patientId}`);

    // Fetch patient with SafeZone and current state in one query
    const patient = await this.prisma.patient.findUnique({
      where: { id: patientId },
      select: {
        safeZoneState: true,
        safeZoneExitedAt: true,
        safeZoneAcknowledgedAt: true,
        consentStatus: true,
        safeZone: {
          select: {
            id: true,
            centerLat: true,
            centerLng: true,
            radiusMeters: true,
            isActive: true,
            name: true,
          },
        },
      },
    });

    if (!patient || !patient.safeZone || !patient.safeZone.isActive) {
      this.logger.debug(`No active SafeZone for patient ${patientId} — skipping`);
      return;
    }

    const zone = patient.safeZone;
    const isInside = isInsideZone(
      latitude,
      longitude,
      zone.centerLat,
      zone.centerLng,
      zone.radiusMeters,
    );

    const now = new Date(recordedAt);
    const currentState = patient.safeZoneState;
    const exitedAt = patient.safeZoneExitedAt;

    // Night mode check
    const hour = now.getHours();
    const isNight = hour >= NIGHT_START_HOUR || hour < NIGHT_END_HOUR;

    // State machine transitions
    if (isInside) {
      // Patient is back inside — reset state
      if (currentState !== SafeZoneState.INSIDE) {
        await this.transitionToInside(patientId, zone);
      }
      // Cancel any pending escalation job
      await this.cancelEscalationJob(patientId);
      return;
    }

    // Patient is OUTSIDE the zone
    if (currentState === SafeZoneState.INSIDE) {
      // First exit detected — transition to EXITED, record exitedAt
      await this.transitionToExited(patientId, now);

      // Schedule Level 1 check (sustained exit confirmation)
      const delayMs = this.getLevel1DelayMs(isNight);
      await this.scheduleLevel1Check(patientId, now, delayMs);
      return;
    }

    if (currentState === SafeZoneState.EXITED) {
      // Already in EXITED state — the Level 1 job will handle escalation
      this.logger.debug(`Patient ${patientId} already EXITED — waiting for Level 1 job`);
      return;
    }

    if (currentState === SafeZoneState.ESCALATED) {
      // Already escalated — nothing to do
      return;
    }
  }

  /**
   * Level 1 job: confirms sustained exit (patient still outside after delay).
   * If still outside, fires ZONE_EXIT to primary caregiver and schedules Level 2.
   */
  @Process(SAFE_ZONE_ESCALATION_JOB)
  async handleEscalationCheck(job: Job<SafeZoneEscalationJobData>): Promise<void> {
    const { patientId, exitedAt: originalExitedAtStr, isLevel2 = false } = job.data;
    this.logger.log(
      `${isLevel2 ? 'Level 2 escalation' : 'Level 1 sustained-exit'} check for patient ${patientId}`,
    );

    const patient = await this.prisma.patient.findUnique({
      where: { id: patientId },
      select: {
        safeZoneState: true,
        safeZoneExitedAt: true,
        safeZoneAcknowledgedAt: true,
        consentStatus: true,
        safeZone: { select: { id: true, name: true, centerLat: true, centerLng: true, radiusMeters: true, isActive: true } },
        userId: true,
        familyMembers: {
          where: { status: 'APPROVED' },
          select: { userId: true, relation: true },
          orderBy: { createdAt: 'asc' }, // first = primary caregiver
        },
      },
    });

    if (!patient || !patient.safeZone || !patient.safeZone.isActive) {
      this.logger.debug(`SafeZone no longer active for patient ${patientId} — cancelling escalation`);
      return;
    }

    // Guard: only act if still in EXITED state with the same exitedAt
    if (patient.safeZoneState !== SafeZoneState.EXITED) {
      this.logger.debug(`Patient ${patientId} no longer EXITED (state: ${patient.safeZoneState}) — skipping`);
      return;
    }

    const originalExitedAt = new Date(originalExitedAtStr);
    if (patient.safeZoneExitedAt?.getTime() !== originalExitedAt.getTime()) {
      this.logger.debug(`ExitedAt mismatch — new exit event superseded this check`);
      return;
    }

    // Re-evaluate current position to confirm still outside
    const latestLocation = await this.prisma.location.findFirst({
      where: { patientId },
      orderBy: { recordedAt: 'desc' },
      select: { lat: true, lng: true, recordedAt: true },
    });

    if (!latestLocation) {
      this.logger.debug(`No location data for patient ${patientId} — cannot confirm exit`);
      return;
    }

    const zone = patient.safeZone;
    const stillOutside = !isInsideZone(
      latestLocation.lat,
      latestLocation.lng,
      zone.centerLat,
      zone.centerLng,
      zone.radiusMeters,
    );

    if (!stillOutside) {
      // Patient returned inside during the delay — state already reset by check job
      this.logger.log(`Patient ${patientId} returned inside during delay — no alert`);
      return;
    }

    if (isLevel2) {
      // A patient "I'm okay" response applies to this exit only and keeps
      // the existing no-response path unchanged for every other exit.
      if (
        patient.safeZoneAcknowledgedAt &&
        patient.safeZoneAcknowledgedAt.getTime() >= originalExitedAt.getTime()
      ) {
        this.logger.log(`Patient ${patientId} acknowledged SafeZone exit — Level 2 suppressed`);
        return;
      }

      await this.fireZoneExit(
        patientId,
        zone,
        patient.userId,
        patient.familyMembers,
        originalExitedAt,
        true,
        patient.consentStatus,
      );
      await this.prisma.patient.update({
        where: { id: patientId },
        data: { safeZoneState: SafeZoneState.ESCALATED },
      });
      return;
    }

    // CONFIRMED SUSTAINED EXIT — fire Level 1 and schedule Level 2.
    await this.fireZoneExit(
      patientId,
      zone,
      patient.userId,
      patient.familyMembers,
      originalExitedAt,
      false,
      patient.consentStatus,
    );

    const isNight = this.isNight(new Date());
    const escalationDelayMs = isNight ? NIGHT_ESCALATION_DELAY_MINUTES * 60_000 : ESCALATION_DELAY_MINUTES * 60_000;
    await this.scheduleLevel2Escalation(patientId, originalExitedAt, escalationDelayMs);
  }

  /** Transitions state to INSIDE and logs activity. */
  private async transitionToInside(patientId: string, zone: { name: string }): Promise<void> {
    await this.prisma.patient.update({
      where: { id: patientId },
      data: {
        safeZoneState: SafeZoneState.INSIDE,
        safeZoneExitedAt: null,
        safeZoneAcknowledgedAt: null,
      },
    });

    await this.activityService.logEvent(
      patientId,
      'LOCATION_UPDATE',
      `Returned to ${zone.name} zone`,
      { zoneName: zone.name, reentry: true },
    );

    this.logger.log(`Patient ${patientId} transitioned to INSIDE`);
  }

  /** Transitions state to EXITED and records exitedAt. */
  private async transitionToExited(patientId: string, exitedAt: Date): Promise<void> {
    await this.prisma.patient.update({
      where: { id: patientId },
      data: {
        safeZoneState: SafeZoneState.EXITED,
        safeZoneExitedAt: exitedAt,
        safeZoneAcknowledgedAt: null,
      },
    });

    this.logger.log(`Patient ${patientId} transitioned to EXITED at ${exitedAt.toISOString()}`);
  }

  /** Schedules the Level 1 sustained-exit check job. */
  private async scheduleLevel1Check(patientId: string, exitedAt: Date, delayMs: number): Promise<void> {
    const jobId = safeZoneEscalationJobId(patientId);
    const opts: JobOptions = {
      delay: delayMs,
      jobId,
      removeOnComplete: true,
      removeOnFail: 50,
      attempts: 1, // No retries for time-sensitive check
    };

    await this.safeZoneQueue.add(SAFE_ZONE_ESCALATION_JOB, { patientId, exitedAt: exitedAt.toISOString() }, opts);
    this.logger.debug(`Scheduled Level 1 check for patient ${patientId} in ${delayMs / 60_000} min`);
  }

  /** Schedules the Level 2 escalation job. */
  private async scheduleLevel2Escalation(patientId: string, exitedAt: Date, delayMs: number): Promise<void> {
    const jobId = safeZoneEscalationJobId(patientId) + '-lvl2';
    const opts: JobOptions = {
      delay: delayMs,
      jobId,
      removeOnComplete: true,
      removeOnFail: 50,
      attempts: 1,
    };

    // Level 2 uses the same job type but with a marker for escalation
    await this.safeZoneQueue.add(
      SAFE_ZONE_ESCALATION_JOB,
      { patientId, exitedAt: exitedAt.toISOString(), isLevel2: true },
      opts,
    );
    this.logger.debug(`Scheduled Level 2 escalation for patient ${patientId} in ${delayMs / 60_000} min`);
  }

  /** Cancels any pending escalation job for the patient. */
  private async cancelEscalationJob(patientId: string): Promise<void> {
    const jobId1 = safeZoneEscalationJobId(patientId);
    const jobId2 = safeZoneEscalationJobId(patientId) + '-lvl2';
    await Promise.all([
      this.safeZoneQueue.removeJobs(jobId1).catch(() => undefined),
      this.safeZoneQueue.removeJobs(jobId2).catch(() => undefined),
    ]);
  }

  /** Fires ZONE_EXIT or ZONE_EXIT_ESCALATED alert to caregivers. */
  private async fireZoneExit(
    patientId: string,
    zone: { name: string },
    patientUserId: string,
    familyMembers: Array<{ userId: string; relation: string }>,
    exitedAt: Date,
    isEscalation: boolean,
    consentStatus: ConsentStatus,
  ): Promise<void> {
    const eventType = isEscalation ? 'ZONE_EXIT_ESCALATED' : 'ZONE_EXIT';
    const title = isEscalation ? 'SafeZone Escalation' : 'SafeZone Exit';
    const body = isEscalation
      ? `Patient has been outside "${zone.name}" for ${ESCALATION_DELAY_MINUTES} minutes — escalating to full circle`
      : `Patient left "${zone.name}" zone (sustained ${SUSTAINED_EXIT_MINUTES} min)`;

    // Log audit event
    await this.activityService.logEvent(
      patientId,
      eventType as any,
      title,
      { zoneName: zone.name, exitedAt: exitedAt.toISOString(), isEscalation },
    );

    if (isEscalation) {
      // Level 2: full circle (patient + all approved family + doctors)
      await this.notificationsService.notifyPatientCircle(patientId, title, body);
      await this.notificationsService.sendPush(patientUserId, title, body);
    } else {
      // Level 1: a gentle, actionable check-in goes to a capable patient.
      // Its metadata is persisted in the inbox and included in the existing
      // push data payload so the client can render the two action buttons.
      if (consentStatus === ConsentStatus.PATIENT) {
        await this.notificationsService.sendPush(
          patientUserId,
          'Everything okay?',
          "You're a bit far from home — everything okay?",
          {
            metadata: {
              type: 'SAFEZONE_SOFT_CHECK',
              patientId,
              exitedAt: exitedAt.toISOString(),
              actions: [
                { id: 'OKAY', label: "I'm okay" },
                { id: 'NEED_HELP', label: 'I need help' },
              ],
              responseEndpoint: `/safezone/${patientId}/soft-notification-response`,
            },
          },
        );
      }

      // Level 1: primary caregiver only (first approved family member).
      const primaryCaregiverId = familyMembers[0]?.userId;
      if (primaryCaregiverId) {
        await this.notificationsService.sendPush(primaryCaregiverId, title, body);
      }
    }

    this.logger.log(`${eventType} fired for patient ${patientId}`);
  }

  private getLevel1DelayMs(isNight: boolean): number {
    return isNight ? NIGHT_ESCALATION_DELAY_MINUTES * 60_000 : SUSTAINED_EXIT_MINUTES * 60_000;
  }

  private isNight(date: Date): boolean {
    const hour = date.getHours();
    return hour >= NIGHT_START_HOUR || hour < NIGHT_END_HOUR;
  }
}
