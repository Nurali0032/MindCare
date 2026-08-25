-- DropIndex
DROP INDEX "Patient_userId_idx";

-- AlterTable
ALTER TABLE "User" ADD COLUMN     "otpAttempts" INTEGER NOT NULL DEFAULT 0;
