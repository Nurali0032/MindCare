import { Injectable, Logger } from '@nestjs/common';
import { Location } from '@prisma/client';

import { mapPrismaError } from '../../common/utils/prisma-error.util';
import { PrismaService } from '../../prisma/prisma.service';

/** Hard cap on rows returned by a single history query. */
export const MAX_HISTORY_POINTS = 5000;

/** Default number of history points returned when no limit is given. */
export const DEFAULT_HISTORY_LIMIT = 1000;

/**
 * API-facing location shape. Matches the mobile `Location` type —
 * `latitude`/`longitude` instead of the raw `lat`/`lng` DB columns.
 */
export interface ApiLocation {
  id: string;
  patientId: string;
  latitude: number;
  longitude: number;
  accuracy: number | null;
  recordedAt: Date;
}

/**
 * Persistence for patient GPS locations.
 */
@Injectable()
export class LocationService {
  private readonly logger = new Logger(LocationService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Maps a raw Prisma row (lat/lng columns) to the client contract
   * (latitude/longitude).
   *
   * @param row - Raw `Location` row.
   * @returns Client-safe location object.
   */
  private toApiLocation(row: Location): ApiLocation {
    return {
      id: row.id,
      patientId: row.patientId,
      latitude: row.lat,
      longitude: row.lng,
      accuracy: row.accuracy ?? null,
      recordedAt: row.recordedAt,
    };
  }

  /**
   * Persists a GPS position for the patient.
   *
   * @param patientId - Patient profile id.
   * @param latitude - Latitude in decimal degrees.
   * @param longitude - Longitude in decimal degrees.
   * @param accuracy - Optional accuracy radius (metres).
   * @returns The created location in API shape.
   */
  async saveLocation(
    patientId: string,
    latitude: number,
    longitude: number,
    accuracy?: number,
  ): Promise<ApiLocation> {
    try {
      const location = await this.prisma.location.create({
        data: {
          patientId,
          lat: latitude, // DB columns remain lat/lng; API speaks lat/lngitude
          lng: longitude,
          ...(accuracy !== undefined ? { accuracy } : {}),
        },
      });
      return this.toApiLocation(location);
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
  async getLatest(patientId: string): Promise<ApiLocation | null> {
    const latest = await this.prisma.location.findFirst({
      where: { patientId },
      orderBy: { recordedAt: 'desc' },
    });
    return latest ? this.toApiLocation(latest) : null;
  }

  /**
   * Returns the location history for the last `hours` hours,
   * oldest first — ready to be drawn on a map polyline.
   *
   * The result is capped (`limit`, max {@link MAX_HISTORY_POINTS}) so a
   * long look-back window over a fast-pinging patient can never return
   * an unbounded result set. When more points exist, only the most
   * recent `limit` are returned (still ordered oldest → newest).
   *
   * @param patientId - Patient profile id.
   * @param hours - Look-back window (1–720). Defaults to 24.
   * @param limit - Max rows to return (1–{@link MAX_HISTORY_POINTS}).
   * @returns Chronological list of locations in API shape.
   */
  async getHistory(
    patientId: string,
    hours = 24,
    limit = DEFAULT_HISTORY_LIMIT,
  ): Promise<ApiLocation[]> {
    const since = new Date(Date.now() - hours * 60 * 60 * 1000);
    const take = Math.min(Math.max(limit, 1), MAX_HISTORY_POINTS);

    // Fetch the newest `take` points, then re-order chronologically.
    const rows = await this.prisma.location.findMany({
      where: {
        patientId,
        recordedAt: { gte: since },
      },
      orderBy: { recordedAt: 'desc' },
      take,
    });

    return rows.reverse().map((row) => this.toApiLocation(row));
  }
}
