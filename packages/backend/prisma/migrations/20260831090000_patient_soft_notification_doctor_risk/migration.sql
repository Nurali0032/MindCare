-- Patient response to a gentle SafeZone check-in, plus manual doctor risk.
ALTER TYPE "ActivityType" ADD VALUE 'ACKNOWLEDGED_BY_PATIENT';

CREATE TYPE "RiskLevel" AS ENUM ('LOW', 'MODERATE', 'HIGH');

ALTER TABLE "Patient"
  ADD COLUMN "safeZoneAcknowledgedAt" TIMESTAMP(3),
  ADD COLUMN "riskLevel" "RiskLevel" NOT NULL DEFAULT 'LOW';

-- Persist action metadata so push and notification-inbox clients render the
-- same check-in actions without introducing a new delivery channel.
ALTER TABLE "Notification" ADD COLUMN "metadata" JSONB;
