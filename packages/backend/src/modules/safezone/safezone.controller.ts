import {
  Controller,
  Get,
  Post,
  Patch,
  Delete,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Body,
} from '@nestjs/common';
import { Role } from '@prisma/client';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiResponse,
} from '@nestjs/swagger';

import { AuthenticatedUser } from '../../common/interfaces/auth.interface';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuth } from '../../common/decorators/jwt-auth.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { UsersService } from '../users/users.service';
import { SafeZoneService } from './safezone.service';
import {
  CreateSafeZoneDto,
  PatientSoftNotificationResponseDto,
  SafeZoneResponseDto,
  SafeZoneStatusDto,
  UpdateSafeZoneDto,
} from './dto/safezone.dto';

@ApiTags('safezone')
@ApiBearerAuth('access-token')
@JwtAuth()
@Controller('safezone')
export class SafeZoneController {
  constructor(
    private readonly safeZoneService: SafeZoneService,
    private readonly usersService: UsersService,
  ) {}

  /** Creates or replaces the SafeZone for the authenticated patient's profile. */
  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create SafeZone for current patient' })
  @ApiResponse({ status: 201, type: SafeZoneResponseDto })
  async create(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: CreateSafeZoneDto,
  ): Promise<SafeZoneResponseDto> {
    const patient = await this.usersService.getOwnPatientProfile(user.id);
    return this.safeZoneService.create(patient.id, dto);
  }

  /** Returns the SafeZone for the authenticated patient's profile. */
  @Get()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get SafeZone for current patient' })
  @ApiResponse({ status: 200, type: SafeZoneResponseDto })
  async findMine(@CurrentUser() user: AuthenticatedUser): Promise<SafeZoneResponseDto | null> {
    const patient = await this.usersService.getOwnPatientProfile(user.id);
    return this.safeZoneService.findByPatient(patient.id);
  }

  /** Returns the SafeZone for a specific patient (family/doctor access). */
  @Get(':patientId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get SafeZone for a patient' })
  @ApiParam({ name: 'patientId', description: 'Patient profile id' })
  @ApiResponse({ status: 200, type: SafeZoneResponseDto })
  async findByPatient(
    @CurrentUser() user: AuthenticatedUser,
    @Param('patientId', ParseUUIDPipe) patientId: string,
  ): Promise<SafeZoneResponseDto | null> {
    await this.usersService.assertPatientAccess(user, patientId);
    return this.safeZoneService.findByPatient(patientId);
  }

  /** Updates the SafeZone for the authenticated patient's profile. */
  @Patch()
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update SafeZone for current patient' })
  @ApiResponse({ status: 200, type: SafeZoneResponseDto })
  async update(
    @CurrentUser() user: AuthenticatedUser,
    @Body() dto: UpdateSafeZoneDto,
  ): Promise<SafeZoneResponseDto> {
    const patient = await this.usersService.getOwnPatientProfile(user.id);
    return this.safeZoneService.update(patient.id, dto);
  }

  /** Updates the SafeZone for a specific patient (family/doctor access). */
  @Patch(':patientId')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update SafeZone for a patient' })
  @ApiParam({ name: 'patientId', description: 'Patient profile id' })
  @ApiResponse({ status: 200, type: SafeZoneResponseDto })
  async updateByPatient(
    @CurrentUser() user: AuthenticatedUser,
    @Param('patientId', ParseUUIDPipe) patientId: string,
    @Body() dto: UpdateSafeZoneDto,
  ): Promise<SafeZoneResponseDto> {
    await this.usersService.assertPatientAccess(user, patientId);
    return this.safeZoneService.update(patientId, dto);
  }

  /** Deletes the SafeZone for the authenticated patient's profile. */
  @Delete()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete SafeZone for current patient' })
  async deleteMine(@CurrentUser() user: AuthenticatedUser): Promise<void> {
    const patient = await this.usersService.getOwnPatientProfile(user.id);
    await this.safeZoneService.delete(patient.id);
  }

  /** Deletes the SafeZone for a specific patient. */
  @Delete(':patientId')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Delete SafeZone for a patient' })
  @ApiParam({ name: 'patientId', description: 'Patient profile id' })
  async deleteByPatient(
    @CurrentUser() user: AuthenticatedUser,
    @Param('patientId', ParseUUIDPipe) patientId: string,
  ): Promise<void> {
    await this.usersService.assertPatientAccess(user, patientId);
    await this.safeZoneService.delete(patientId);
  }

  /** Returns the current SafeZone state machine status for a patient. */
  @Get(':patientId/status')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get SafeZone state machine status' })
  @ApiParam({ name: 'patientId', description: 'Patient profile id' })
  @ApiResponse({ status: 200, type: SafeZoneStatusDto })
  async getStatus(
    @CurrentUser() user: AuthenticatedUser,
    @Param('patientId', ParseUUIDPipe) patientId: string,
  ): Promise<SafeZoneStatusDto> {
    await this.usersService.assertPatientAccess(user, patientId);

    const patient = await this.usersService['prisma'].patient.findUnique({
      where: { id: patientId },
      select: {
        safeZoneState: true,
        safeZoneExitedAt: true,
        safeZone: { select: { id: true, patientId: true, centerLat: true, centerLng: true, radiusMeters: true, name: true, isActive: true, createdAt: true, updatedAt: true } },
      },
    });

    if (!patient) {
      return { state: 'INSIDE', zone: null };
    }

    return {
      state: patient.safeZoneState,
      exitedAt: patient.safeZoneExitedAt ?? undefined,
      zone: patient.safeZone
        ? {
            id: patient.safeZone.id,
            patientId: patient.safeZone.patientId,
            centerLat: patient.safeZone.centerLat,
            centerLng: patient.safeZone.centerLng,
            radiusMeters: patient.safeZone.radiusMeters,
            name: patient.safeZone.name,
            isActive: patient.safeZone.isActive,
            createdAt: patient.safeZone.createdAt,
            updatedAt: patient.safeZone.updatedAt,
          }
        : null,
    };
  }

  /**
   * Handles the two actions included in a PATIENT-consent SafeZone check-in.
   * This deliberately remains a small authenticated API action so the mobile
   * push/inbox UI can use the same existing notification delivery path.
   */
  @Post(':patientId/soft-notification-response')
  @Roles(Role.PATIENT)
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Answer a SafeZone check-in (PATIENT only)' })
  @ApiParam({ name: 'patientId', description: 'Patient profile id' })
  async respondToSoftNotification(
    @CurrentUser() user: AuthenticatedUser,
    @Param('patientId', ParseUUIDPipe) patientId: string,
    @Body() dto: PatientSoftNotificationResponseDto,
  ) {
    await this.usersService.assertPatientAccess(user, patientId);
    return this.safeZoneService.respondToSoftNotification(patientId, dto.response);
  }
}
