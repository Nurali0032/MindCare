-- CreateEnum
CREATE TYPE "ConsentStatus" AS ENUM ('PATIENT', 'GUARDIAN', 'REVOKED');

-- CreateEnum
CREATE TYPE "SafeZoneState" AS ENUM ('INSIDE', 'EXITED', 'ESCALATED');

-- CreateEnum
CREATE TYPE "LocationSource" AS ENUM ('GPS', 'WIFI', 'CELL', 'FUSED');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ActivityType" ADD VALUE 'ZONE_EXIT';
ALTER TYPE "ActivityType" ADD VALUE 'ZONE_EXIT_ESCALATED';
ALTER TYPE "ActivityType" ADD VALUE 'DEVICE_OFFLINE';

-- AlterTable
ALTER TABLE "Patient" ADD COLUMN     "consentDate" TIMESTAMP(3),
ADD COLUMN     "consentRevokedAt" TIMESTAMP(3),
ADD COLUMN     "consentStatus" "ConsentStatus" NOT NULL DEFAULT 'PATIENT',
ADD COLUMN     "guardianId" TEXT,
ADD COLUMN     "guardianshipDocUrl" TEXT,
ADD COLUMN     "lastSeenAt" TIMESTAMP(3),
ADD COLUMN     "safeZoneExitedAt" TIMESTAMP(3),
ADD COLUMN     "safeZoneState" "SafeZoneState" NOT NULL DEFAULT 'INSIDE';

-- CreateTable
CREATE TABLE "SafeZone" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "centerLat" DOUBLE PRECISION NOT NULL,
    "centerLng" DOUBLE PRECISION NOT NULL,
    "radiusMeters" INTEGER NOT NULL DEFAULT 500,
    "name" TEXT NOT NULL DEFAULT 'Home',
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SafeZone_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "LocationEvent" (
    "id" TEXT NOT NULL,
    "patientId" TEXT NOT NULL,
    "lat" DOUBLE PRECISION NOT NULL,
    "lng" DOUBLE PRECISION NOT NULL,
    "accuracy" DOUBLE PRECISION,
    "speed" DOUBLE PRECISION,
    "bearing" DOUBLE PRECISION,
    "source" "LocationSource" NOT NULL DEFAULT 'GPS',
    "recordedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "LocationEvent_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "SafeZone_patientId_key" ON "SafeZone"("patientId");

-- CreateIndex
CREATE INDEX "LocationEvent_patientId_recordedAt_idx" ON "LocationEvent"("patientId", "recordedAt");

-- CreateIndex
CREATE INDEX "LocationEvent_receivedAt_idx" ON "LocationEvent"("receivedAt");

-- CreateIndex
CREATE INDEX "Patient_safeZoneState_idx" ON "Patient"("safeZoneState");

-- CreateIndex
CREATE INDEX "Patient_lastSeenAt_idx" ON "Patient"("lastSeenAt");

-- AddForeignKey
ALTER TABLE "SafeZone" ADD CONSTRAINT "SafeZone_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "LocationEvent" ADD CONSTRAINT "LocationEvent_patientId_fkey" FOREIGN KEY ("patientId") REFERENCES "Patient"("id") ON DELETE CASCADE ON UPDATE CASCADE;
