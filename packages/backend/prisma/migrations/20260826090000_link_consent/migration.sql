-- Link-patient consent flow: family→patient links now require
-- explicit patient approval before any data access is granted.
-- Existing links predate the consent feature and are grandfathered in
-- as APPROVED so no user loses access after deploy.

CREATE TYPE "LinkStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

ALTER TABLE "FamilyMember" ADD COLUMN "status" "LinkStatus" NOT NULL DEFAULT 'PENDING';
ALTER TABLE "FamilyMember" ADD COLUMN "decidedAt" TIMESTAMP(3);

UPDATE "FamilyMember" SET "status" = 'APPROVED', "decidedAt" = "createdAt";
