import {
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

import { AuthenticatedUser } from '../../common/interfaces/auth.interface';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuth } from '../../common/decorators/jwt-auth.decorator';
import { UsersService } from '../users/users.service';
import {
  ApiLocation,
  DEFAULT_HISTORY_LIMIT,
  LocationService,
  MAX_HISTORY_POINTS,
} from './location.service';

/** Query parameters for the location history endpoint. */
export class LocationHistoryQueryDto {
  /** Look-back window in hours (1–720). Defaults to 24. */
  @ApiPropertyOptional({
    name: 'hours',
    example: 24,
    default: 24,
    minimum: 1,
    maximum: 720,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(720)
  hours: number = 24;

  /** Max points returned (1–5000). Defaults to 1000 (most recent). */
  @ApiPropertyOptional({
    name: 'limit',
    example: DEFAULT_HISTORY_LIMIT,
    default: DEFAULT_HISTORY_LIMIT,
    minimum: 1,
    maximum: MAX_HISTORY_POINTS,
  })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_HISTORY_POINTS)
  limit: number = DEFAULT_HISTORY_LIMIT;
}

/**
 * REST endpoints for historical/latest patient locations.
 * Live tracking happens over the `/location` WebSocket namespace.
 */
@ApiTags('location')
@ApiBearerAuth('access-token')
@JwtAuth()
@Controller('location')
export class LocationController {
  constructor(
    private readonly locationService: LocationService,
    private readonly usersService: UsersService,
  ) {}

  /** Most recent known position of the patient. */
  @Get(':patientId/latest')
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'patientId', description: 'Patient profile id' })
  @ApiOperation({ summary: 'Latest patient position' })
  async getLatest(
    @CurrentUser() user: AuthenticatedUser,
    @Param('patientId', ParseUUIDPipe) patientId: string,
  ): Promise<ApiLocation | null> {
    await this.usersService.assertPatientAccess(user, patientId);
    return this.locationService.getLatest(patientId);
  }

  /** Position history for the last N hours (default 24), oldest first. */
  @Get(':patientId/history')
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'patientId', description: 'Patient profile id' })
  @ApiOperation({ summary: 'Patient location history' })
  async getHistory(
    @CurrentUser() user: AuthenticatedUser,
    @Param('patientId', ParseUUIDPipe) patientId: string,
    @Query() query: LocationHistoryQueryDto,
  ): Promise<ApiLocation[]> {
    await this.usersService.assertPatientAccess(user, patientId);
    return this.locationService.getHistory(patientId, query.hours, query.limit);
  }
}
