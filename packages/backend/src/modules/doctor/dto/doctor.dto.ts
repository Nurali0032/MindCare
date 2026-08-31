import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { RiskLevel } from '@prisma/client';
import { IsEnum, IsInt, IsOptional, Max, Min } from 'class-validator';

/** Configures the summary window; short bounded windows keep this demo cheap. */
export class WanderingSummaryQueryDto {
  @ApiPropertyOptional({ default: 30, minimum: 1, maximum: 365 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  days?: number = 30;
}

/** The manual clinician-set risk level for a patient. */
export class UpdateRiskLevelDto {
  @ApiProperty({ enum: RiskLevel })
  @IsEnum(RiskLevel)
  riskLevel!: RiskLevel;
}
