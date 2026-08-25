import { Transform } from 'class-transformer';
import { ApiPropertyOptional } from '@nestjs/swagger';
import { TaskCategory } from '@prisma/client';
import { IsBoolean, IsEnum, IsISO8601, IsOptional } from 'class-validator';

/** Query parameters for GET /tasks/:patientId. */
export class FindTasksQueryDto {
  /** Only tasks scheduled on this ISO date (`YYYY-MM-DD`). */
  @ApiPropertyOptional({ example: '2026-08-25', required: false })
  @IsOptional()
  @IsISO8601({}, { message: 'date must be a valid ISO-8601 date' })
  date?: string;

  /** Filter by completion state (`true`/`false`). */
  @ApiPropertyOptional({ type: Boolean, required: false })
  @IsOptional()
  @Transform(({ value }) => {
    if (value === true || value === 'true' || value === '1') return true;
    if (value === false || value === 'false' || value === '0') return false;
    return value;
  })
  @IsBoolean()
  done?: boolean;

  /** Filter by task category. */
  @ApiPropertyOptional({ enum: TaskCategory, required: false })
  @IsOptional()
  @IsEnum(TaskCategory)
  category?: TaskCategory;
}
