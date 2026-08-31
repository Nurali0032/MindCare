import { Injectable } from '@nestjs/common';
import { ActivityType, RiskLevel } from '@prisma/client';

import { PrismaService } from '../../prisma/prisma.service';

const SUMMARY_TYPES = [
  ActivityType.ZONE_EXIT,
  ActivityType.ZONE_EXIT_ESCALATED,
  ActivityType.SOS_TRIGGERED,
  ActivityType.DEVICE_OFFLINE,
];

type SummaryCountKey =
  'zoneExit' | 'zoneExitEscalated' | 'sosTriggered' | 'deviceOffline';

export interface SummaryCounts {
  zoneExit: number;
  zoneExitEscalated: number;
  sosTriggered: number;
  deviceOffline: number;
}

const EMPTY_COUNTS = (): SummaryCounts => ({
  zoneExit: 0,
  zoneExitEscalated: 0,
  sosTriggered: 0,
  deviceOffline: 0,
});

function countKey(type: ActivityType): SummaryCountKey {
  switch (type) {
    case ActivityType.ZONE_EXIT:
      return 'zoneExit';
    case ActivityType.ZONE_EXIT_ESCALATED:
      return 'zoneExitEscalated';
    case ActivityType.SOS_TRIGGERED:
      return 'sosTriggered';
    case ActivityType.DEVICE_OFFLINE:
      return 'deviceOffline';
    default:
      throw new Error(`Unsupported doctor-summary activity type: ${type}`);
  }
}

/** Monday 00:00 UTC is sufficient for a simple demo frequency chart. */
function weekStartUtc(date: Date): string {
  const result = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()),
  );
  const daysSinceMonday = (result.getUTCDay() + 6) % 7;
  result.setUTCDate(result.getUTCDate() - daysSinceMonday);
  return result.toISOString().slice(0, 10);
}

@Injectable()
export class DoctorService {
  constructor(private readonly prisma: PrismaService) {}

  /** Returns audit-log event counts and a compact weekly trend for one patient. */
  async getWanderingSummary(patientId: string, days = 30) {
    const to = new Date();
    const from = new Date(to.getTime() - days * 24 * 60 * 60 * 1000);
    const events = await this.prisma.activityEvent.findMany({
      where: {
        patientId,
        type: { in: SUMMARY_TYPES },
        createdAt: { gte: from, lte: to },
      },
      select: { type: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    });

    const counts = EMPTY_COUNTS();
    const weekly = new Map<string, SummaryCounts>();
    for (const event of events) {
      const key = countKey(event.type);
      counts[key] += 1;

      const week = weekStartUtc(event.createdAt);
      const weekCounts = weekly.get(week) ?? EMPTY_COUNTS();
      weekCounts[key] += 1;
      weekly.set(week, weekCounts);
    }

    return {
      window: { days, from: from.toISOString(), to: to.toISOString() },
      counts,
      eventsByWeek: [...weekly.entries()].map(([weekStart, weekCounts]) => ({
        weekStart,
        ...weekCounts,
      })),
    };
  }

  /** Persists only the manual doctor-set risk level; no automatic scoring. */
  async updateRiskLevel(patientId: string, riskLevel: RiskLevel) {
    return this.prisma.patient.update({
      where: { id: patientId },
      data: { riskLevel },
      select: { id: true, riskLevel: true, updatedAt: true },
    });
  }
}
