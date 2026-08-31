import { ApiProperty } from '@nestjs/swagger';
import { RepeatType, TaskCategory } from '@prisma/client';
import {
  IsEnum,
  IsISO8601,
  IsString,
  IsUUID,
  MaxLength,
  MinLength,
} from 'class-validator';

/** Payload for creating a care task for a patient. */
export class CreateTaskDto {
  /** Short human-readable task title. */
  @ApiProperty({ minLength: 2, maxLength: 100, example: 'Take blood pressure pill' })
  @IsString()
  @MinLength(2, { message: 'Title must be at least 2 characters long' })
  @MaxLength(100)
  title!: string;

  /** Task category shown as an icon in the mobile app. */
  @ApiProperty({ enum: TaskCategory, example: TaskCategory.PILL })
  @IsEnum(TaskCategory)
  category!: TaskCategory;

  /** ISO-8601 timestamp of the first occurrence. */
  @ApiProperty({ format: 'date-time', example: '2026-08-25T09:00:00.000Z' })
  @IsISO8601({}, { message: 'scheduledAt must be a valid ISO-8601 date' })
  scheduledAt!: string;

  /**
   * Recurrence rule for the task. Named `repeatType` to match the
   * mobile `CreateTaskPayload` — mapped to Prisma's `repeat` column
   * in TasksService.
   */
  @ApiProperty({ enum: RepeatType, example: RepeatType.DAILY })
  @IsEnum(RepeatType)
  repeatType!: RepeatType;

  /** Patient profile this task belongs to. */
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  patientId!: string;
}
