import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsNumber, IsOptional, IsUUID, Max, Min } from 'class-validator';

/** Socket.io payload for `update-location` events. */
export class UpdateLocationDto {
  /** Patient profile the position belongs to. */
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  patientId!: string;

  /** Latitude in decimal degrees. */
  @ApiProperty({ example: 51.1694, minimum: -90, maximum: 90 })
  @IsNumber()
  @Min(-90)
  @Max(90)
  latitude!: number;

  /** Longitude in decimal degrees. */
  @ApiProperty({ example: 71.4491, minimum: -180, maximum: 180 })
  @IsNumber()
  @Min(-180)
  @Max(180)
  longitude!: number;

  /** GPS accuracy radius in metres. */
  @ApiPropertyOptional({ example: 12.5, minimum: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber()
  @Min(0)
  accuracy?: number;
}

/** Socket.io payload for `subscribe-patient` events. */
export class SubscribePatientDto {
  /** Patient profile to receive live locations for. */
  @ApiProperty({ format: 'uuid' })
  @IsUUID()
  patientId!: string;
}
