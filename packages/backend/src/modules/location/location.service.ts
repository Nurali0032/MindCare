import { Injectable, Logger } from '@nestjs/common';
import { Location } from '@prisma/client';

import { mapPrismaError } from '../../common/utils/prisma-error.util';
import { PrismaService } from '../../prisma/prisma.service';

/**
 * Persistence for patient GPS locations.
 */
@Injectable()
export class LocationService {
  private readonly logger = new Logger(LocationService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Persists a GPS position for the patient.
   *
   * @param patientId - Patient profile id.
   * @param lat - Latitude in decimal degrees.
   * @param lng - Longitude in decimal degrees.
   * @param accuracy - Optional accuracy radius (metres).
   * @returns The created location row.
   */
  async saveLocation(
    patientId: string,
    lat: number,
    lng: number,
    accuracy?: number,
  ): Promise<Location> {
    try {
      const location = await this.prisma.location.create({
        data: {
          patientId,
          lat,
          lng,
          ...(accuracy !== undefined ? { accuracy } : {}),
        },
      });
      return location;
    } catch (error) {
      // FK violation surfaces as P2003 when the patient is gone.
      mapPrismaError(error);
      throw error;
    }
  }

  /**
   * Returns the most recent known position of the patient.
   *
   * @param patientId - Patient profile id.
   * @returns Latest location or null when none exists.
   */
  async getLatest(patientId: string): Promise<Location | null> {
    return this.prisma.location.findFirst({
      where: { patientId },
      orderBy: { recordedAt: 'desc' },
    });
  }

  /**
   * Returns the location history for the last `hours` hours,
   * oldest first — ready to be drawn on a map polyline.
   *
   * @param patientId - Patient profile id.
   * @param hours - Look-back window (1–720). Defaults to 24.
   * @returns Chronological list of locations.
   */
  async getHistory(patientId: string, hours = 24): Promise<Location[]> {
    const since = new Date(Date.now() - hours * 60 * 60 * 1000);

    return this.prisma.location.findMany({
      where: {
        patientId,
        recordedAt: { gte: since },
      },
      orderBy: { recordedAt: 'asc' },
    });
  }
}
