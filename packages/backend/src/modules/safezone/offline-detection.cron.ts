import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';
import { SafeZoneState } from '@prisma/client';

import { almatyHour, ALMATY_TIME_ZONE } from '../../common/utils/datetime.util';
import { PrismaService } from '../../prisma/prisma.service';
import { ActivityService } from '../activity/activity.service';
import { NotificationsService } from '../notifications/notifications.service';

/** Default threshold for considering a device offline (minutes). */
const DEFAULT_OFFLINE_THRESHOLD_MINUTES = 30;

/** Hours during which offline detection is active (configurable). Default: always. */
const DEFAULT_OFFLINE_CHECK_HOURS = '0-23';

/**
 * Cron job that checks for patients who have not sent location updates
 * within the configured threshold and fires a DEVICE_OFFLINE alert.
 */
@Injectable()
export class OfflineDetectionCron {
  private readonly logger = new Logger(OfflineDetectionCron.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    private readonly activityService: ActivityService,
    private readonly notificationsService: NotificationsService,
  ) {}

  /**
   * Runs every N minutes (configurable, default 5).
   * Checks patients with active SafeZones who are expected to be tracked.
   */
  @Cron('*/5 * * * *')
  async checkOfflineDevices(): Promise<void> {
    const thresholdMinutes = this.configService.get<number>(
      'OFFLINE_THRESHOLD_MINUTES',
      DEFAULT_OFFLINE_THRESHOLD_MINUTES,
    );
    const cutoff = new Date(Date.now() - thresholdMinutes * 60_000);

    // Check if current hour is within allowed check window
    if (!this.isCheckHourAllowed()) {
      this.logger.debug('Offline check skipped — outside allowed hours');
      return;
    }

    try {
      // Find patients who:
      // 1. Have an active SafeZone
      // 2. Are not in ESCALATED state (already being handled)
      // 3. Have a lastSeenAt older than cutoff
      // 4. Have consentStatus != REVOKED
      const patients = await this.prisma.patient.findMany({
        where: {
          safeZone: { isActive: true },
          safeZoneState: { not: SafeZoneState.ESCALATED },
          lastSeenAt: { lt: cutoff },
          consentStatus: { not: 'REVOKED' },
        },
        select: {
          id: true,
          userId: true,
          lastSeenAt: true,
          safeZone: { select: { name: true } },
          familyMembers: {
            where: { status: 'APPROVED' },
            select: { userId: true, relation: true },
            orderBy: { createdAt: 'asc' },
          },
        },
      });

      if (patients.length === 0) {
        return;
      }

      this.logger.log(
        `Offline detection: ${patients.length} patient(s) offline > ${thresholdMinutes} min`,
      );

      for (const patient of patients) {
        await this.fireDeviceOfflineAlert(patient, thresholdMinutes);
      }
    } catch (error) {
      this.logger.error(
        `Offline detection failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  /**
   * Fires DEVICE_OFFLINE alert to primary caregiver.
   * Logs audit event and sends push notification.
   */
  private async fireDeviceOfflineAlert(
    patient: {
      id: string;
      userId: string;
      lastSeenAt: Date | null;
      safeZone: { name: string } | null;
      familyMembers: Array<{ userId: string; relation: string }>;
    },
    thresholdMinutes: number,
  ): Promise<void> {
    const title = 'Device Offline';
    const zoneName = patient.safeZone?.name ?? 'SafeZone';
    const lastSeen = patient.lastSeenAt
      ? patient.lastSeenAt.toLocaleTimeString('en-GB', {
          hour: '2-digit',
          minute: '2-digit',
          timeZone: ALMATY_TIME_ZONE,
        })
      : 'never';

    const body = `No location update from "${zoneName}" for ${thresholdMinutes}+ minutes (last seen ${lastSeen})`;

    // Log audit event
    await this.activityService.logEvent(patient.id, 'DEVICE_OFFLINE', title, {
      zoneName,
      lastSeenAt: patient.lastSeenAt?.toISOString() ?? null,
      thresholdMinutes,
    });

    // Notify primary caregiver (first approved family member)
    const primaryCaregiverId = patient.familyMembers[0]?.userId;
    if (primaryCaregiverId) {
      await this.notificationsService
        .sendPush(primaryCaregiverId, title, body)
        .catch((err) => {
          this.logger.error(
            `Failed to send offline alert to ${primaryCaregiverId}: ${err}`,
          );
        });
    }

    this.logger.log(`DEVICE_OFFLINE fired for patient ${patient.id}`);
  }

  /** Checks if current hour is within the allowed check window. */
  private isCheckHourAllowed(now = new Date()): boolean {
    const hoursConfig = this.configService.get<string>(
      'OFFLINE_CHECK_HOURS',
      DEFAULT_OFFLINE_CHECK_HOURS,
    );

    try {
      const [startStr, endStr] = hoursConfig.split('-');
      const start = parseInt(startStr, 10);
      const end = parseInt(endStr, 10);
      const hour = almatyHour(now);

      if (start <= end) {
        return hour >= start && hour <= end;
      } else {
        // Overnight window (e.g., 22-6)
        return hour >= start || hour <= end;
      }
    } catch {
      // Invalid config — allow all hours
      return true;
    }
  }
}
