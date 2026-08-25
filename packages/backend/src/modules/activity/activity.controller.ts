import { Controller, Get, HttpCode, HttpStatus, Param, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';

import { AuthenticatedUser } from '../../common/interfaces/auth.interface';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuth } from '../../common/decorators/jwt-auth.decorator';
import { PaginationDto } from '../../common/dto/pagination.dto';
import { UsersService } from '../users/users.service';
import { ActivityService } from './activity.service';

/**
 * Patient activity feed and daily statistics.
 * Access: PATIENT (own data), linked FAMILY members, DOCTOR staff.
 */
@ApiTags('activity')
@ApiBearerAuth('access-token')
@JwtAuth()
@Controller('activity')
export class ActivityController {
  constructor(
    private readonly activityService: ActivityService,
    private readonly usersService: UsersService,
  ) {}

  /** Paginated activity feed for the patient (newest first). */
  @Get(':patientId')
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'patientId', description: 'Patient profile id' })
  @ApiOperation({ summary: 'Get patient activity feed' })
  async getFeed(
    @CurrentUser() user: AuthenticatedUser,
    @Param('patientId') patientId: string,
    @Query() pagination: PaginationDto,
  ) {
    await this.usersService.assertPatientAccess(user, patientId);
    return this.activityService.getFeed(patientId, pagination);
  }

  /** Daily aggregate stats (tasks done/missed, calls, location updates). */
  @Get(':patientId/stats')
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'patientId', description: 'Patient profile id' })
  @ApiOperation({ summary: 'Get patient daily statistics' })
  async getStats(
    @CurrentUser() user: AuthenticatedUser,
    @Param('patientId') patientId: string,
    @Query('date') date?: string,
  ) {
    await this.usersService.assertPatientAccess(user, patientId);
    return this.activityService.getTodayStats(patientId, date);
  }
}
