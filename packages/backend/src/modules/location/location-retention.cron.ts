import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron } from '@nestjs/schedule';

import { PrismaService } from '../../prisma/prisma.service';

/** Default look-back window before GPS rows are purged. */
const DEFAULT_RETENTION_DAYS = 30;

/**
 * Housekeeping: the `Location` table grows with every GPS ping and is
 * only queried over short look-back windows (max 720h), so anything
 * older than the retention window is deleted nightly.
 *
 * Runs at 03:00 server time (≈ off-peak for KZ users). Failures are
 * logged and retried on the next run — never crash the process.
 */
@Injectable()
export class LocationRetentionCron {
  private readonly logger = new Logger(LocationRetentionCron.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  /**
   * Deletes `Location` rows created before the retention cutoff.
   */
  @Cron('0 3 * * *')
  async purgeOldLocations(): Promise<void> {
    const days = this.configService.get<number>(
      'LOCATION_RETENTION_DAYS',
      DEFAULT_RETENTION_DAYS,
    );
    const cutoff = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    try {
      const result = await this.prisma.location.deleteMany({
        where: { createdAt: { lt: cutoff } },
      });

      if (result.count > 0) {
        this.logger.log(
          `Location retention: deleted ${result.count} row(s) older than ${days}d`,
        );
      }
    } catch (error) {
      this.logger.error(
        `Location retention purge failed: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }
  }
}
