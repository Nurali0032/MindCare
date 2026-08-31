import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Query,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import { ApiBearerAuth, ApiOperation, ApiParam, ApiTags } from '@nestjs/swagger';

import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuth } from '../../common/decorators/jwt-auth.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { AuthenticatedUser } from '../../common/interfaces/auth.interface';
import { UsersService } from '../users/users.service';
import { DoctorService } from './doctor.service';
import { UpdateRiskLevelDto, WanderingSummaryQueryDto } from './dto/doctor.dto';

/** Clinician-only views for patients with an approved link. */
@ApiTags('doctor')
@ApiBearerAuth('access-token')
@JwtAuth()
@Roles(Role.DOCTOR)
@Controller('doctor/patients')
export class DoctorController {
  constructor(
    private readonly doctorService: DoctorService,
    private readonly usersService: UsersService,
  ) {}

  @Get(':patientId/wandering-summary')
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'patientId', description: 'Patient profile id' })
  @ApiOperation({ summary: 'Get wandering and offline event summary (DOCTOR only)' })
  async wanderingSummary(
    @CurrentUser() user: AuthenticatedUser,
    @Param('patientId', ParseUUIDPipe) patientId: string,
    @Query() query: WanderingSummaryQueryDto,
  ) {
    await this.usersService.assertPatientAccess(user, patientId);
    return this.doctorService.getWanderingSummary(patientId, query.days);
  }

  @Patch(':patientId/risk-level')
  @HttpCode(HttpStatus.OK)
  @ApiParam({ name: 'patientId', description: 'Patient profile id' })
  @ApiOperation({ summary: 'Set a patient risk level manually (DOCTOR only)' })
  async updateRiskLevel(
    @CurrentUser() user: AuthenticatedUser,
    @Param('patientId', ParseUUIDPipe) patientId: string,
    @Body() dto: UpdateRiskLevelDto,
  ) {
    await this.usersService.assertPatientAccess(user, patientId);
    return this.doctorService.updateRiskLevel(patientId, dto.riskLevel);
  }
}
