-- AlterEnum
ALTER TYPE "ActivityType" ADD VALUE 'SOS_TRIGGERED';

-- AlterTable
ALTER TABLE "Task" ADD COLUMN     "reminderSentAt" TIMESTAMP(3);
