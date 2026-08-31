import { ForbiddenException, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ActivityType, RiskLevel } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';

const ANALYTICS_TYPES = [
  ActivityType.ZONE_EXIT,
  ActivityType.ZONE_EXIT_ESCALATED,
  ActivityType.SOS_TRIGGERED,
  ActivityType.DEVICE_OFFLINE,
  ActivityType.ACKNOWLEDGED_BY_PATIENT,
] as const;

const OUTCOME_TYPES = new Set<ActivityType>([
  ActivityType.ACKNOWLEDGED_BY_PATIENT,
  ActivityType.ZONE_EXIT_ESCALATED,
]);

const ANALYTICS_TIME_ZONE = 'Asia/Almaty';
const HOUR_FORMATTER = new Intl.DateTimeFormat('en-GB', {
  hour: '2-digit',
  hourCycle: 'h23',
  timeZone: ANALYTICS_TIME_ZONE,
});

@Injectable()
export class AnalyticsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
  ) {}

  assertAdmin(userId: string): void {
    const allowedIds = (
      this.configService.get<string>('ANALYTICS_ADMIN_USER_IDS') ?? ''
    )
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean);

    if (!allowedIds.includes(userId)) {
      throw new ForbiddenException('Analytics access is restricted');
    }
  }

  async getOverview(days: number) {
    const to = new Date();
    const from = new Date(to.getTime() - days * 24 * 60 * 60 * 1000);

    const [groupedCounts, timeline, zoneExits, activeSafeZones, risks] =
      await Promise.all([
        this.prisma.activityEvent.groupBy({
          by: ['type'],
          where: {
            type: { in: [...ANALYTICS_TYPES] },
            createdAt: { gte: from, lte: to },
          },
          _count: { _all: true },
        }),
        this.prisma.activityEvent.findMany({
          where: {
            type: {
              in: [
                ActivityType.ZONE_EXIT,
                ActivityType.ACKNOWLEDGED_BY_PATIENT,
                ActivityType.ZONE_EXIT_ESCALATED,
              ],
            },
            createdAt: { gte: from, lte: to },
          },
          select: { patientId: true, type: true, createdAt: true },
          orderBy: [{ patientId: 'asc' }, { createdAt: 'asc' }],
        }),
        this.prisma.activityEvent.findMany({
          where: {
            type: ActivityType.ZONE_EXIT,
            createdAt: { gte: from, lte: to },
          },
          select: { createdAt: true },
        }),
        this.prisma.safeZone.count({ where: { isActive: true } }),
        this.prisma.patient.groupBy({
          by: ['riskLevel'],
          _count: { _all: true },
        }),
      ]);

    const counts: Record<(typeof ANALYTICS_TYPES)[number], number> = {
      ZONE_EXIT: 0,
      ZONE_EXIT_ESCALATED: 0,
      SOS_TRIGGERED: 0,
      DEVICE_OFFLINE: 0,
      ACKNOWLEDGED_BY_PATIENT: 0,
    };
    for (const row of groupedCounts) {
      if (row.type in counts) {
        counts[row.type as keyof typeof counts] = row._count._all;
      }
    }

    const pendingExitByPatient = new Map<string, Date>();
    const outcomeDurationsMs: number[] = [];
    for (const event of timeline) {
      if (event.type === ActivityType.ZONE_EXIT) {
        pendingExitByPatient.set(event.patientId, event.createdAt);
        continue;
      }
      if (!OUTCOME_TYPES.has(event.type)) {
        continue;
      }
      const exitAt = pendingExitByPatient.get(event.patientId);
      if (exitAt) {
        outcomeDurationsMs.push(event.createdAt.getTime() - exitAt.getTime());
        pendingExitByPatient.delete(event.patientId);
      }
    }

    const exitsByHour = Array.from({ length: 24 }, (_, hour) => ({
      hour,
      count: 0,
    }));
    for (const exit of zoneExits) {
      exitsByHour[Number(HOUR_FORMATTER.format(exit.createdAt))].count += 1;
    }

    const riskLevelBreakdown: Record<RiskLevel, number> = {
      LOW: 0,
      MODERATE: 0,
      HIGH: 0,
    };
    for (const row of risks) {
      riskLevelBreakdown[row.riskLevel] = row._count._all;
    }

    const acknowledgments = counts.ACKNOWLEDGED_BY_PATIENT;
    const escalations = counts.ZONE_EXIT_ESCALATED;
    const resolvedExits = acknowledgments + escalations;
    const averageOutcomeMs =
      outcomeDurationsMs.length === 0
        ? null
        : outcomeDurationsMs.reduce((sum, value) => sum + value, 0) /
          outcomeDurationsMs.length;

    return {
      window: { days, from: from.toISOString(), to: to.toISOString() },
      eventCounts: counts,
      acknowledgmentVsEscalation: {
        acknowledgments,
        escalations,
        acknowledgmentShare:
          resolvedExits === 0 ? null : acknowledgments / resolvedExits,
        escalationShare: resolvedExits === 0 ? null : escalations / resolvedExits,
        acknowledgmentsPerEscalation:
          escalations === 0 ? null : acknowledgments / escalations,
      },
      averageExitToOutcomeMinutes:
        averageOutcomeMs === null ? null : averageOutcomeMs / 60_000,
      matchedExitOutcomePairs: outcomeDurationsMs.length,
      zoneExitsByHour: {
        timeZone: ANALYTICS_TIME_ZONE,
        buckets: exitsByHour,
      },
      activeSafeZones,
      patientsWithRiskLevel: Object.values(riskLevelBreakdown).reduce(
        (sum, value) => sum + value,
        0,
      ),
      riskLevelBreakdown,
    };
  }
}
