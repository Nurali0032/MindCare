import {
  ActivityType,
  ConsentStatus,
  Language,
  LinkStatus,
  LocationSource,
  Prisma,
  PrismaClient,
  Relation,
  RiskLevel,
  Role,
  SafeZoneState,
} from '@prisma/client';

const prisma = new PrismaClient();

/** Almaty city centre, close to Republic Square. */
const HOME = {
  latitude: 43.238949,
  longitude: 76.889709,
  radiusMeters: 500,
};

const DEMO_ACCOUNTS = {
  patient: {
    name: 'Aigul Sarsembayeva',
    phone: '+77015550101',
    role: Role.PATIENT,
    language: Language.ru,
  },
  primaryFamily: {
    name: 'Murat Sarsembayev',
    phone: '+77015550102',
    role: Role.FAMILY,
    language: Language.ru,
  },
  secondaryFamily: {
    name: 'Dana Sarsembayeva',
    phone: '+77015550103',
    role: Role.FAMILY,
    language: Language.ru,
  },
  doctor: {
    name: 'Dr. Elena Volkova',
    phone: '+77015550104',
    role: Role.DOCTOR,
    language: Language.ru,
  },
} as const;

type DemoAccount = (typeof DEMO_ACCOUNTS)[keyof typeof DEMO_ACCOUNTS];

/**
 * Creates a date at an Almaty wall-clock hour. Almaty is UTC+5 and does not
 * observe daylight saving time, so analytics' Asia/Almaty hourly buckets stay
 * predictable regardless of the machine running this seed.
 */
function almatyDate(daysAgo: number, hour: number, minute = 0): Date {
  const now = new Date();
  const almatyNow = new Date(now.getTime() + 5 * 60 * 60 * 1000);
  const utc = Date.UTC(
    almatyNow.getUTCFullYear(),
    almatyNow.getUTCMonth(),
    almatyNow.getUTCDate() - daysAgo,
    hour - 5,
    minute,
  );
  return new Date(utc);
}

function minutesAfter(date: Date, minutes: number): Date {
  return new Date(date.getTime() + minutes * 60_000);
}

function outsideLocation(index: number): { latitude: number; longitude: number } {
  // All points are roughly 700–900 m from Home: clearly beyond the 500 m zone.
  const offsets = [
    [0.0066, 0.0022],
    [-0.0061, 0.0034],
    [0.0031, -0.0082],
    [-0.0044, -0.0069],
  ] as const;
  const [latOffset, lngOffset] = offsets[index % offsets.length];
  return {
    latitude: HOME.latitude + latOffset,
    longitude: HOME.longitude + lngOffset,
  };
}

async function upsertUser(account: DemoAccount) {
  return prisma.user.upsert({
    where: { phone: account.phone },
    create: { ...account },
    update: {
      name: account.name,
      role: account.role,
      language: account.language,
      passwordHash: null,
      refreshToken: null,
      otpCode: null,
      otpExpiresAt: null,
      otpAttempts: 0,
      fcmToken: null,
    },
  });
}

async function clearDemoData(): Promise<void> {
  const accounts = Object.values(DEMO_ACCOUNTS);
  const existingUsers = await prisma.user.findMany({
    where: { phone: { in: accounts.map((account) => account.phone) } },
    select: { id: true },
  });
  const userIds = existingUsers.map((user) => user.id);

  if (userIds.length === 0) {
    return;
  }

  // Tasks are the only direct User relation without an on-delete cascade.
  // This keeps re-seeding isolated to these well-known demo accounts.
  await prisma.task.deleteMany({ where: { createdById: { in: userIds } } });
  await prisma.user.deleteMany({ where: { id: { in: userIds } } });
}

async function main(): Promise<void> {
  await clearDemoData();

  const patientUser = await upsertUser(DEMO_ACCOUNTS.patient);
  const primaryFamilyUser = await upsertUser(DEMO_ACCOUNTS.primaryFamily);
  const secondaryFamilyUser = await upsertUser(DEMO_ACCOUNTS.secondaryFamily);
  const doctorUser = await upsertUser(DEMO_ACCOUNTS.doctor);

  const patient = await prisma.patient.create({
    data: {
      userId: patientUser.id,
      consentStatus: ConsentStatus.PATIENT,
      consentDate: almatyDate(30, 9),
      riskLevel: RiskLevel.MODERATE,
      safeZoneState: SafeZoneState.INSIDE,
      lastSeenAt: new Date(),
    },
  });

  await prisma.safeZone.create({
    data: {
      patientId: patient.id,
      name: 'Home',
      centerLat: HOME.latitude,
      centerLng: HOME.longitude,
      radiusMeters: HOME.radiusMeters,
      isActive: true,
    },
  });

  // Production selects the first approved link, ordered by createdAt, as primary.
  await prisma.familyMember.create({
    data: {
      userId: primaryFamilyUser.id,
      patientId: patient.id,
      relation: Relation.spouse,
      status: LinkStatus.APPROVED,
      createdAt: almatyDate(30, 9),
      decidedAt: almatyDate(30, 9, 5),
    },
  });
  await prisma.familyMember.create({
    data: {
      userId: secondaryFamilyUser.id,
      patientId: patient.id,
      relation: Relation.daughter,
      status: LinkStatus.APPROVED,
      createdAt: almatyDate(29, 9),
      decidedAt: almatyDate(29, 9, 5),
    },
  });
  // Doctor authorization is supplied by Role.DOCTOR plus an approved link.
  await prisma.familyMember.create({
    data: {
      userId: doctorUser.id,
      patientId: patient.id,
      relation: Relation.other,
      status: LinkStatus.APPROVED,
      createdAt: almatyDate(28, 10),
      decidedAt: almatyDate(28, 10, 5),
    },
  });

  const activityEvents: Prisma.ActivityEventCreateManyInput[] = [];
  const locationEvents: Prisma.LocationEventCreateManyInput[] = [];
  const exits = [
    { daysAgo: 29, hour: 10, minute: 20, outcome: 'acknowledged', outcomeMinutes: 8 },
    { daysAgo: 26, hour: 23, minute: 10, outcome: 'acknowledged', outcomeMinutes: 7 },
    { daysAgo: 24, hour: 16, minute: 5, outcome: 'escalated', outcomeMinutes: 15 },
    { daysAgo: 22, hour: 15, minute: 30, outcome: 'acknowledged', outcomeMinutes: 6 },
    { daysAgo: 18, hour: 5, minute: 5, outcome: 'acknowledged', outcomeMinutes: 4 },
    { daysAgo: 16, hour: 22, minute: 30, outcome: 'escalated', outcomeMinutes: 2 },
    { daysAgo: 14, hour: 12, minute: 40, outcome: 'acknowledged', outcomeMinutes: 8 },
    { daysAgo: 10, hour: 21, minute: 45, outcome: 'acknowledged', outcomeMinutes: 9 },
    { daysAgo: 7, hour: 9, minute: 55, outcome: 'acknowledged', outcomeMinutes: 7 },
    { daysAgo: 4, hour: 11, minute: 15, outcome: 'escalated', outcomeMinutes: 15 },
  ] as const;

  for (const [index, exit] of exits.entries()) {
    const exitedAt = almatyDate(exit.daysAgo, exit.hour, exit.minute);
    const outcomeAt = minutesAfter(exitedAt, exit.outcomeMinutes);
    const position = outsideLocation(index);

    locationEvents.push({
      patientId: patient.id,
      lat: position.latitude,
      lng: position.longitude,
      accuracy: 14 + (index % 4) * 3,
      speed: 0.8,
      bearing: 90,
      source: LocationSource.GPS,
      recordedAt: exitedAt,
      receivedAt: minutesAfter(exitedAt, 1),
    });
    activityEvents.push({
      patientId: patient.id,
      type: ActivityType.ZONE_EXIT,
      description: 'SafeZone Exit',
      metadata: {
        zoneName: 'Home',
        exitedAt: exitedAt.toISOString(),
        isEscalation: false,
        seededScenario: 'sustained-exit',
      },
      createdAt: exitedAt,
    });

    if (exit.outcome === 'acknowledged') {
      activityEvents.push({
        patientId: patient.id,
        type: ActivityType.ACKNOWLEDGED_BY_PATIENT,
        description: 'Patient confirmed they are okay after leaving the SafeZone',
        metadata: {
          exitedAt: exitedAt.toISOString(),
          response: 'OKAY',
          respondedAt: outcomeAt.toISOString(),
          seededScenario: 'benign-exit',
        },
        createdAt: outcomeAt,
      });
    } else {
      activityEvents.push({
        patientId: patient.id,
        type: ActivityType.ZONE_EXIT_ESCALATED,
        description: 'SafeZone Escalation',
        metadata: {
          zoneName: 'Home',
          exitedAt: exitedAt.toISOString(),
          isEscalation: true,
          seededScenario: 'unanswered-exit',
        },
        createdAt: outcomeAt,
      });
    }
  }

  const sosAt = almatyDate(12, 14, 20);
  activityEvents.push({
    patientId: patient.id,
    type: ActivityType.SOS_TRIGGERED,
    description: 'Patient requested help',
    metadata: { source: 'PATIENT_APP', seededScenario: 'manual-sos' },
    createdAt: sosAt,
  });

  for (const [daysAgo, hour] of [
    [20, 8],
    [6, 19],
  ] as const) {
    const lastSeenAt = almatyDate(daysAgo, hour);
    activityEvents.push({
      patientId: patient.id,
      type: ActivityType.DEVICE_OFFLINE,
      description: 'Device Offline',
      metadata: {
        zoneName: 'Home',
        lastSeenAt: lastSeenAt.toISOString(),
        thresholdMinutes: 30,
        seededScenario: 'offline-detection',
      },
      createdAt: minutesAfter(lastSeenAt, 30),
    });
  }

  // A current in-zone point keeps the demo in a clean, non-escalated state.
  const now = new Date();
  locationEvents.push({
    patientId: patient.id,
    lat: HOME.latitude + 0.0004,
    lng: HOME.longitude - 0.0003,
    accuracy: 12,
    speed: 0,
    bearing: 0,
    source: LocationSource.GPS,
    recordedAt: now,
    receivedAt: now,
  });

  await prisma.$transaction([
    prisma.locationEvent.createMany({ data: locationEvents }),
    prisma.location.create({
      data: {
        patientId: patient.id,
        lat: HOME.latitude + 0.0004,
        lng: HOME.longitude - 0.0003,
        accuracy: 12,
        recordedAt: now,
      },
    }),
    prisma.activityEvent.createMany({ data: activityEvents }),
    prisma.notification.createMany({
      data: [
        {
          userId: primaryFamilyUser.id,
          title: 'SafeZone Escalation',
          body: 'Aigul remained outside "Home" and the care circle was alerted.',
          metadata: { patientId: patient.id, seededScenario: 'unanswered-exit' },
          sentAt: almatyDate(4, 11, 30),
        },
        {
          userId: secondaryFamilyUser.id,
          title: 'SafeZone Escalation',
          body: 'Aigul remained outside "Home" and the care circle was alerted.',
          metadata: { patientId: patient.id, seededScenario: 'unanswered-exit' },
          sentAt: almatyDate(4, 11, 30),
        },
        {
          userId: doctorUser.id,
          title: 'SafeZone Escalation',
          body: 'Aigul remained outside "Home" and the care circle was alerted.',
          metadata: { patientId: patient.id, seededScenario: 'unanswered-exit' },
          sentAt: almatyDate(4, 11, 30),
        },
      ],
    }),
  ]);

  console.log('\nMindCare demo data seeded successfully.');
  console.log(
    'Patient: ' + DEMO_ACCOUNTS.patient.name + ' — ' + DEMO_ACCOUNTS.patient.phone,
  );
  console.log(
    'Primary family: ' +
      DEMO_ACCOUNTS.primaryFamily.name +
      ' — ' +
      DEMO_ACCOUNTS.primaryFamily.phone,
  );
  console.log(
    'Secondary family: ' +
      DEMO_ACCOUNTS.secondaryFamily.name +
      ' — ' +
      DEMO_ACCOUNTS.secondaryFamily.phone,
  );
  console.log(
    'Doctor: ' + DEMO_ACCOUNTS.doctor.name + ' — ' + DEMO_ACCOUNTS.doctor.phone,
  );
  console.log('Development OTP: 123456 (request a fresh OTP before logging in).');
  console.log(
    'The application uses phone-based OTP login; demo accounts have no email login.',
  );
  console.log('Demo patient ID: ' + patient.id + '\n');
  console.log(
    'Demo doctor user ID (for ANALYTICS_ADMIN_USER_IDS): ' + doctorUser.id + '\n',
  );
}

main()
  .catch((error: unknown) => {
    console.error('Failed to seed MindCare demo data:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
