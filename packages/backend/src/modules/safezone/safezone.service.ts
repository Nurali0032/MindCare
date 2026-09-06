import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bull';
import type { Queue } from 'bull';
import { ConsentStatus, Prisma, SafeZone } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';
import {
  CreateSafeZoneDto,
  PatientSoftNotificationResponse,
  SafeZoneResponseDto,
  UpdateSafeZoneDto,
} from './dto/safezone.dto';
import { ActivityService } from '../activity/activity.service';
import { safeZoneEscalationJobId } from './types/safezone.job';

/** Haversine distance in metres between two lat/lng points. */
export function haversineDistance(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number,
): number {
  const R = 6371000; // Earth radius in metres
  const toRad = (deg: number) => (deg * Math.PI) / 180;

  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);

  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;

  return 2 * R * Math.asin(Math.sqrt(a));
}

/** Checks if a point is inside a circular zone. */
export function isInsideZone(
  lat: number,
  lng: number,
  zoneCenterLat: number,
  zoneCenterLng: number,
  zoneRadiusMeters: number,
): boolean {
  const distance = haversineDistance(lat, lng, zoneCenterLat, zoneCenterLng);
  return distance <= zoneRadiusMeters;
}

@Injectable()
export class SafeZoneService {
  private readonly logger = new Logger(SafeZoneService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly activityService: ActivityService,
    @InjectQueue('safezone') private readonly safeZoneQueue: Queue,
  ) {}

  /**
   * Applies a patient's answer to the Level 1 check-in for the active exit.
   * An "okay" answer cancels Level 2 for this exit; a help answer immediately
   * reuses the SOS fan-out pipeline.
   */
  async respondToSoftNotification(
    patientId: string,
    response: PatientSoftNotificationResponse,
  ): Promise<{ response: PatientSoftNotificationResponse; escalated: boolean }> {
    const patient = await this.prisma.patient.findUnique({
      where: { id: patientId },
      select: {
        consentStatus: true,
        safeZoneState: true,
        safeZoneIncidentId: true,
        safeZoneExitedAt: true,
      },
    });

    if (!patient) {
      throw new ConflictException('Patient no longer exists');
    }
    if (patient.consentStatus !== ConsentStatus.PATIENT) {
      throw new ForbiddenException(
        'Patient check-in responses require patient consent status',
      );
    }
    if (patient.safeZoneState !== 'EXITED' || !patient.safeZoneExitedAt) {
      throw new ConflictException('There is no active SafeZone check-in to answer');
    }

    const respondedAt = new Date();
    if (response === PatientSoftNotificationResponse.OKAY) {
      await this.prisma.patient.update({
        where: { id: patientId },
        data: { safeZoneAcknowledgedAt: respondedAt },
      });
      await this.activityService.logEvent(
        patientId,
        'ACKNOWLEDGED_BY_PATIENT',
        'Patient confirmed they are okay after leaving the SafeZone',
        {
          exitedAt: patient.safeZoneExitedAt.toISOString(),
          response: 'OKAY',
          respondedAt: respondedAt.toISOString(),
        },
      );
      await this.cancelLevel2Escalation(patientId, patient.safeZoneIncidentId);
      return { response, escalated: false };
    }

    // Mark this SafeZone incident handled before fan-out so a queued Level 2
    // job cannot deliver a duplicate escalation while the SOS is being sent.
    await this.prisma.patient.update({
      where: { id: patientId },
      data: { safeZoneState: 'ESCALATED', safeZoneAcknowledgedAt: respondedAt },
    });
    await this.cancelLevel2Escalation(patientId, patient.safeZoneIncidentId);
    await this.activityService.triggerSos(patientId, {
      source: 'SAFEZONE_SOFT_NOTIFICATION',
      response: 'NEED_HELP',
      exitedAt: patient.safeZoneExitedAt.toISOString(),
      respondedAt: respondedAt.toISOString(),
    });

    return { response, escalated: true };
  }

  private async cancelLevel2Escalation(
    patientId: string,
    incidentId: string | null,
  ): Promise<void> {
    if (!incidentId) {
      return;
    }
    await this.safeZoneQueue
      .removeJobs(safeZoneEscalationJobId(patientId, incidentId, true))
      .catch((error: unknown) => {
        this.logger.warn(
          `Could not cancel Level 2 SafeZone job for ${patientId}: ${
            error instanceof Error ? error.message : String(error)
          }`,
        );
      });
  }

  private toResponse(zone: SafeZone): SafeZoneResponseDto {
    return {
      id: zone.id,
      patientId: zone.patientId,
      centerLat: zone.centerLat,
      centerLng: zone.centerLng,
      radiusMeters: zone.radiusMeters,
      name: zone.name,
      isActive: zone.isActive,
      createdAt: zone.createdAt,
      updatedAt: zone.updatedAt,
    };
  }

  async create(
    patientId: string,
    dto: CreateSafeZoneDto,
  ): Promise<SafeZoneResponseDto> {
    const existing = await this.prisma.safeZone.findUnique({ where: { patientId } });
    if (existing) {
      throw new Error('SafeZone already exists for this patient — use PATCH to update');
    }

    const zone = await this.prisma.safeZone.create({
      data: {
        patientId,
        centerLat: dto.centerLat,
        centerLng: dto.centerLng,
        radiusMeters: dto.radiusMeters ?? 500,
        name: dto.name ?? 'Home',
        isActive: dto.isActive ?? true,
      },
    });

    this.logger.log(`Created SafeZone for patient ${patientId}`);
    return this.toResponse(zone);
  }

  async findByPatient(patientId: string): Promise<SafeZoneResponseDto | null> {
    const zone = await this.prisma.safeZone.findUnique({ where: { patientId } });
    return zone ? this.toResponse(zone) : null;
  }

  async update(
    patientId: string,
    dto: UpdateSafeZoneDto,
  ): Promise<SafeZoneResponseDto> {
    const data: Prisma.SafeZoneUpdateInput = {};

    if (dto.centerLat !== undefined) data.centerLat = dto.centerLat;
    if (dto.centerLng !== undefined) data.centerLng = dto.centerLng;
    if (dto.radiusMeters !== undefined) data.radiusMeters = dto.radiusMeters;
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.isActive !== undefined) data.isActive = dto.isActive;

    const zone = await this.prisma.safeZone.update({
      where: { patientId },
      data,
    });

    this.logger.log(`Updated SafeZone for patient ${patientId}`);
    return this.toResponse(zone);
  }

  async delete(patientId: string): Promise<void> {
    await this.prisma.safeZone.delete({ where: { patientId } });
    this.logger.log(`Deleted SafeZone for patient ${patientId}`);
  }

  /**
   * Evaluates whether the patient is inside their SafeZone.
   * Returns { isInside, distanceMeters }.
   */
  async evaluateLocation(
    patientId: string,
    latitude: number,
    longitude: number,
  ): Promise<{ isInside: boolean; distanceMeters: number } | null> {
    const zone = await this.prisma.safeZone.findUnique({
      where: { patientId },
      select: { centerLat: true, centerLng: true, radiusMeters: true, isActive: true },
    });

    if (!zone || !zone.isActive) {
      return null;
    }

    const distance = haversineDistance(
      latitude,
      longitude,
      zone.centerLat,
      zone.centerLng,
    );

    return { isInside: distance <= zone.radiusMeters, distanceMeters: distance };
  }
}
