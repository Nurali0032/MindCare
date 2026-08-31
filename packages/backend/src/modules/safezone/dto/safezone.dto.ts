import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsEnum, IsNumber, IsOptional, IsString, Max, Min } from 'class-validator';

export enum PatientSoftNotificationResponse {
  OKAY = 'OKAY',
  NEED_HELP = 'NEED_HELP',
}

/** Response selected by a patient from the gentle SafeZone check-in. */
export class PatientSoftNotificationResponseDto {
  @ApiProperty({ enum: PatientSoftNotificationResponse })
  @IsEnum(PatientSoftNotificationResponse)
  response!: PatientSoftNotificationResponse;
}

export class CreateSafeZoneDto {
  @ApiProperty({ example: 51.1694, minimum: -90, maximum: 90 })
  @IsNumber()
  @Min(-90)
  @Max(90)
  centerLat!: number;

  @ApiProperty({ example: 71.4491, minimum: -180, maximum: 180 })
  @IsNumber()
  @Min(-180)
  @Max(180)
  centerLng!: number;

  @ApiPropertyOptional({ example: 500, minimum: 50, maximum: 5000, default: 500 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(50)
  @Max(5000)
  radiusMeters?: number = 500;

  @ApiPropertyOptional({ example: 'Home', default: 'Home' })
  @IsOptional()
  @IsString()
  name?: string = 'Home';

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean = true;
}

export class UpdateSafeZoneDto {
  @ApiPropertyOptional({ example: 51.1694, minimum: -90, maximum: 90 })
  @IsOptional()
  @IsNumber()
  @Min(-90)
  @Max(90)
  centerLat?: number;

  @ApiPropertyOptional({ example: 71.4491, minimum: -180, maximum: 180 })
  @IsOptional()
  @IsNumber()
  @Min(-180)
  @Max(180)
  centerLng?: number;

  @ApiPropertyOptional({ example: 500, minimum: 50, maximum: 5000 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(50)
  @Max(5000)
  radiusMeters?: number;

  @ApiPropertyOptional({ example: 'Home' })
  @IsOptional()
  @IsString()
  name?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  isActive?: boolean;
}

export class SafeZoneResponseDto {
  @ApiProperty({ format: 'uuid' })
  id!: string;

  @ApiProperty({ format: 'uuid' })
  patientId!: string;

  @ApiProperty({ example: 51.1694 })
  centerLat!: number;

  @ApiProperty({ example: 71.4491 })
  centerLng!: number;

  @ApiProperty({ example: 500 })
  radiusMeters!: number;

  @ApiProperty({ example: 'Home' })
  name!: string;

  @ApiProperty({ example: true })
  isActive!: boolean;

  @ApiProperty()
  createdAt!: Date;

  @ApiProperty()
  updatedAt!: Date;
}

export class SafeZoneStatusDto {
  @ApiProperty({ enum: ['INSIDE', 'EXITED', 'ESCALATED'] })
  state!: 'INSIDE' | 'EXITED' | 'ESCALATED';

  @ApiPropertyOptional()
  exitedAt?: Date;

  @ApiPropertyOptional()
  escalatedAt?: Date;

  @ApiProperty()
  zone!: SafeZoneResponseDto | null;
}
