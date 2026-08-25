import {
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { FamilyMember, Patient } from '@prisma/client';
import { Role } from '@prisma/client';

import { AuthenticatedUser } from '../../common/interfaces/auth.interface';
import { mapPrismaError } from '../../common/utils/prisma-error.util';
import { PrismaService } from '../../prisma/prisma.service';
import { LinkPatientDto, UpdateUserDto } from './dto/update-user.dto';

/** Patient with basic owner contact info (safe fields only). */
export interface PatientSummary {
  id: string;
  name: string;
  phone: string;
  createdAt: Date;
}

/** Family member entry with user contact info. */
export interface FamilyMemberSummary {
  id: string;
  relation: string;
  user: { id: string; name: string; phone: string };
  createdAt: Date;
}

/**
 * User profile management and family↔patient linking.
 * Also hosts `assertPatientAccess` — the single source of truth
 * for "may this user see this patient?" used by tasks/location/activity.
 */
@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Loads a user by id including their patient profile and
   * family-member links.
   *
   * @param id - User id.
   * @returns The user record.
   * @throws NotFoundException when the user does not exist.
   */
  async findById(id: string) {
    const user = await this.prisma.user.findUnique({
      where: { id },
      include: {
        patientProfile: true,
        familyMembers: {
          include: {
            patient: { include: { user: { select: { name: true, phone: true } } } },
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const safeUser = this.stripSecrets(user);

    // Client-facing convenience fields: the app resolves data queries by
    // patient profile id, never by user id.
    // - PATIENT → their own profile
    // - FAMILY  → patients they are linked to
    const ownPatientId = safeUser.patientProfile?.id;
    const linkedPatientIds =
      safeUser.familyMembers?.map((member) => member.patientId) ?? [];

    return {
      ...safeUser,
      linkedPatientId:
        user.role === Role.PATIENT
          ? (ownPatientId ?? null)
          : (linkedPatientIds[0] ?? null),
      linkedPatientIds:
        user.role === Role.PATIENT
          ? ownPatientId
            ? [ownPatientId]
            : []
          : linkedPatientIds,
    };
  }

  /**
   * Updates the authenticated user's own mutable fields (name/language).
   *
   * @param userId - Authenticated user id.
   * @param dto - Fields to update.
   * @returns Updated safe user object.
   */
  async updateMe(userId: string, dto: UpdateUserDto) {
    try {
      const user = await this.prisma.user.update({
        where: { id: userId },
        data: {
          ...(dto.name !== undefined ? { name: dto.name.trim() } : {}),
          ...(dto.language !== undefined ? { language: dto.language } : {}),
        },
      });
      return this.stripSecrets(user);
    } catch (error) {
      mapPrismaError(error, { P2025: 'User not found' });
      throw error;
    }
  }

  /**
   * Registers a Firebase Cloud Messaging device token for push notifications.
   *
   * @param userId - Authenticated user id.
   * @param fcmToken - Device token from Firebase SDK.
   */
  async saveFcmToken(userId: string, fcmToken: string): Promise<void> {
    try {
      await this.prisma.user.update({
        where: { id: userId },
        data: { fcmToken },
      });
    } catch (error) {
      mapPrismaError(error, { P2025: 'User not found' });
      throw error;
    }
  }

  /**
   * Links the current FAMILY/DOCTOR user to a patient found by phone.
   *
   * @param userId - Authenticated user id.
   * @param dto - Contains the patient's phone number.
   * @returns The created FamilyMember link.
   * @throws NotFoundException when no patient exists for that phone.
   * @throws ConflictException when the link already exists (P2002).
   */
  async linkPatient(userId: string, dto: LinkPatientDto): Promise<FamilyMember> {
    const patientOwner = await this.prisma.user.findUnique({
      where: { phone: dto.patientPhone },
      include: { patientProfile: true },
    });

    if (!patientOwner || !patientOwner.patientProfile) {
      throw new NotFoundException('Patient with this phone number not found');
    }

    try {
      const link = await this.prisma.familyMember.create({
        data: {
          userId,
          patientId: patientOwner.patientProfile.id,
        },
        include: {
          patient: {
            include: { user: { select: { name: true, phone: true } } },
          },
        },
      });
      this.logger.log(`Linked user ${userId} → patient ${link.patientId}`);
      return link;
    } catch (error) {
      mapPrismaError(error, {
        P2002: 'You are already linked to this patient',
      });
      throw error;
    }
  }

  /**
   * Lists all patients the current user is linked to as a family member.
   *
   * @param userId - Authenticated FAMILY user id.
   * @returns Array of patient summaries.
   */
  async getMyPatients(userId: string): Promise<PatientSummary[]> {
    const links = await this.prisma.familyMember.findMany({
      where: { userId },
      include: {
        patient: {
          include: { user: { select: { name: true, phone: true } } },
        },
      },
      orderBy: { createdAt: 'asc' },
    });

    return links.map((link) => ({
      id: link.patient.id,
      name: link.patient.user.name,
      phone: link.patient.user.phone,
      createdAt: link.patient.createdAt,
    }));
  }

  /**
   * Lists all family members linked to the given patient
   * (used by PATIENT accounts to see who has access).
   *
   * @param patientId - Patient profile id.
   * @returns Array of family member summaries.
   */
  async getMyFamily(patientId: string): Promise<FamilyMemberSummary[]> {
    const members = await this.prisma.familyMember.findMany({
      where: { patientId },
      include: { user: { select: { id: true, name: true, phone: true } } },
      orderBy: { createdAt: 'asc' },
    });

    return members.map((member) => ({
      id: member.id,
      relation: member.relation,
      user: member.user,
      createdAt: member.createdAt,
    }));
  }

  /**
   * Resolves the patient profile owned by a PATIENT user.
   *
   * @param userId - Authenticated PATIENT user id.
   * @returns The patient profile.
   * @throws ForbiddenException when the user has no patient profile.
   */
  async getOwnPatientProfile(userId: string): Promise<Patient> {
    const patient = await this.prisma.patient.findUnique({
      where: { userId },
    });

    if (!patient) {
      throw new ForbiddenException('Current user does not have a patient profile');
    }
    return patient;
  }

  /**
   * Central authorization check: may `user` access data of `patientId`?
   *
   * Rules:
   * - PATIENT  → only for their own profile
   * - FAMILY   → only when linked via FamilyMember
   * - DOCTOR   → allowed (clinic staff oversight)
   *
   * @param user - Authenticated principal.
   * @param patientId - Target patient profile id.
   * @throws ForbiddenException when access is not allowed.
   * @throws NotFoundException when the target patient does not exist.
   */
  async assertPatientAccess(user: AuthenticatedUser, patientId: string): Promise<void> {
    const patient = await this.prisma.patient.findUnique({
      where: { id: patientId },
      select: { id: true, userId: true },
    });

    if (!patient) {
      throw new NotFoundException('Patient not found');
    }

    switch (user.role) {
      case Role.PATIENT:
        if (patient.userId !== user.id) {
          throw new ForbiddenException('You can only access your own data');
        }
        break;
      case Role.FAMILY: {
        const link = await this.prisma.familyMember.findFirst({
          where: { userId: user.id, patientId },
          select: { id: true },
        });
        if (!link) {
          throw new ForbiddenException('You are not linked to this patient');
        }
        break;
      }
      case Role.DOCTOR:
        break; // clinic staff — allowed by design
      default:
        throw new ForbiddenException('Access denied');
    }
  }

  /**
   * Removes sensitive columns before returning a user entity.
   *
   * @param user - Raw user row (with optional relations).
   * @returns Same structure without passwordHash/refreshToken/otp fields.
   */
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  private stripSecrets<T extends Record<string, any>>(user: T): T {
    const { passwordHash, refreshToken, otpCode, otpExpiresAt, ...rest } = user;
    void passwordHash;
    void refreshToken;
    void otpCode;
    void otpExpiresAt;
    return rest as T;
  }
}
