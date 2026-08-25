import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { AuthenticatedUser } from '../../common/interfaces/auth.interface';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuth } from '../../common/decorators/jwt-auth.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { Role } from '@prisma/client';
import { FcmTokenDto, LinkPatientDto, UpdateUserDto } from './dto/update-user.dto';
import { FamilyMemberSummary, PatientSummary, UsersService } from './users.service';

/**
 * Profile and patient-linking endpoints. All routes require a valid JWT.
 */
@ApiTags('users')
@ApiBearerAuth('access-token')
@JwtAuth()
@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  /** Returns the current user's profile with relations. */
  @Get('me')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Get current user profile' })
  async me(@CurrentUser() user: AuthenticatedUser) {
    return this.usersService.findById(user.id);
  }

  /** Updates name/language of the current user. */
  @Patch('me')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Update current user profile' })
  async updateMe(@CurrentUser('id') userId: string, @Body() dto: UpdateUserDto) {
    return this.usersService.updateMe(userId, dto);
  }

  /** Registers the device token used for Firebase push notifications. */
  @Patch('me/fcm-token')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Save Firebase device token for push' })
  async saveFcmToken(
    @CurrentUser('id') userId: string,
    @Body() dto: FcmTokenDto,
  ): Promise<{ saved: true }> {
    await this.usersService.saveFcmToken(userId, dto.fcmToken);
    return { saved: true };
  }

  /** Links the current user (family member) to an existing patient. */
  @Post('link-patient')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Link to an existing patient by phone number' })
  async linkPatient(@CurrentUser('id') userId: string, @Body() dto: LinkPatientDto) {
    return this.usersService.linkPatient(userId, dto);
  }

  /** Lists patients linked to the current FAMILY user. */
  @Get('my-patients')
  @Roles(Role.FAMILY)
  @ApiOperation({ summary: 'List patients I am linked to (FAMILY only)' })
  async myPatients(@CurrentUser('id') userId: string): Promise<PatientSummary[]> {
    return this.usersService.getMyPatients(userId);
  }

  /** Lists family members linked to the current PATIENT's profile. */
  @Get('my-family')
  @Roles(Role.PATIENT)
  @ApiOperation({ summary: 'List my linked family members (PATIENT only)' })
  async myFamily(@CurrentUser('id') userId: string): Promise<FamilyMemberSummary[]> {
    const patient = await this.usersService.getOwnPatientProfile(userId);
    return this.usersService.getMyFamily(patient.id);
  }
}
