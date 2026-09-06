-- Correlates one SafeZone exit with its own delayed Bull jobs. This prevents a
-- later exit from colliding with or being cancelled by an earlier incident.
ALTER TABLE "Patient" ADD COLUMN "safeZoneIncidentId" TEXT;
