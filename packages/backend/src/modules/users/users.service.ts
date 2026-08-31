import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { FamilyMember, LinkStatus, Patient } from '@prisma/client';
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
  riskLevel: string;
  createdAt: Date;
}

/** Family member entry with user contact info. */
export interface FamilyMemberSummary {
  id: string;
  relation: string;
  status: string;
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
      safeUser.familyMembers
        ?.filter((member) => member.status === LinkStatus.APPROVED)
        .map((member) => member.patientId) ?? [];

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
   * Clears the stored Firebase device token (e.g. on logout) so the user
   * no longer receives push notifications on that device.
   *
   * @param userId - Authenticated user id.
   */
  async clearFcmToken(userId: string): Promise<void> {
    try {
      await this.prisma.user.update({
        where: { id: userId },
        data: { fcmToken: null },
      });
    } catch (error) {
      mapPrismaError(error, { P2025: 'User not found' });
      throw error;
    }
  }

  /**
   * Creates a PENDING link request from the current FAMILY/DOCTOR user
   * to a patient found by phone. The patient must approve the request
   * ({@link decideLinkRequest}) before any data is shared — knowing a
   * phone number alone grants nothing.
   *
   * @param userId - Authenticated user id.
   * @param dto - Contains the patient's phone number.
   * @returns The created FamilyMember request (status PENDING).
   * @throws NotFoundException when no patient exists for that phone.
   * @throws ConflictException when a link/request already exists (P2002).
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
          status: LinkStatus.PENDING,
        },
        include: {
          patient: {
            include: { user: { select: { name: true, phone: true } } },
          },
        },
      });
      this.logger.log(
        `Link requested: user ${userId} → patient ${link.patientId} (pending approval)`,
      );
      return link;
    } catch (error) {
      mapPrismaError(error, {
        P2002: 'You are already linked to (or pending with) this patient',
      });
      throw error;
    }
  }

  /**
   * Lists PENDING link requests addressed to the current PATIENT user.
   *
   * @param userId - Authenticated PATIENT user id.
   * @returns Pending requests with requester contact info.
   */
  async getLinkRequests(userId: string): Promise<FamilyMember[]> {
    const patient = await this.getOwnPatientProfile(userId);

    return this.prisma.familyMember.findMany({
      where: { patientId: patient.id, status: LinkStatus.PENDING },
      include: { user: { select: { id: true, name: true, phone: true } } },
      orderBy: { createdAt: 'asc' },
    });
  }

  /**
   * Approves or rejects a pending link request. Only the PATIENT who
   * owns the target profile may decide it.
   *
   * @param userId - Authenticated PATIENT user id.
   * @param requestId - FamilyMember (request) id.
   * @param approve - True to approve, false to reject.
   * @returns The updated FamilyMember row.
   * @throws NotFoundException when the request does not exist.
   * @throws ForbiddenException when the patient does not own the request.
   * @throws BadRequestException when the request was already decided.
   */
  async decideLinkRequest(
    userId: string,
    requestId: string,
    approve: boolean,
  ): Promise<FamilyMember> {
    const patient = await this.getOwnPatientProfile(userId);

    const request = await this.prisma.familyMember.findUnique({
      where: { id: requestId },
    });

    if (!request || request.patientId !== patient.id) {
      throw new NotFoundException('Link request not found');
    }

    if (request.status !== LinkStatus.PENDING) {
      throw new ConflictException('This link request has already been decided');
    }

    const updated = await this.prisma.familyMember.update({
      where: { id: requestId },
      data: {
        status: approve ? LinkStatus.APPROVED : LinkStatus.REJECTED,
        decidedAt: new Date(),
      },
      include: { user: { select: { id: true, name: true, phone: true } } },
    });

    this.logger.log(
      `Link request ${requestId} ${approve ? 'approved' : 'rejected'} by patient user ${userId}`,
    );
    return updated;
  }

  /**
   * Lists all approved patients the current user is linked to as a
   * family member.
   *
   * @param userId - Authenticated FAMILY user id.
   * @returns Array of patient summaries.
   */
  async getMyPatients(userId: string): Promise<PatientSummary[]> {
    const links = await this.prisma.familyMember.findMany({
      where: { userId, status: LinkStatus.APPROVED },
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
      riskLevel: link.patient.riskLevel,
      createdAt: link.patient.createdAt,
    }));
  }

  /**
   * Lists all family members linked to the given patient
   * (used by PATIENT accounts to see who has access, including
   * pending requests awaiting their decision).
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
      status: member.status,
      user: member.user,
      createdAt: member.createdAt,
    }));
  }

  /**
   * Resolves every patient profile id the user may act on:
   * - PATIENT → their own profile id
   * - FAMILY  → ids of patients with APPROVED links
   * - DOCTOR  → [] (doctors address patients explicitly)
   *
   * Used by auth responses (`linkedPatientIds`) so clients never need
   * a second round-trip after login.
   *
   * @param userId - User id.
   * @returns Linked patient profile ids (may be empty).
   */
  async getLinkedPatientIds(userId: string): Promise<string[]> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        role: true,
        patientProfile: { select: { id: true } },
        familyMembers: {
          where: { status: LinkStatus.APPROVED },
          select: { patientId: true },
          orderBy: { createdAt: 'asc' },
        },
      },
    });

    if (!user) {
      return [];
    }

    if (user.role === Role.PATIENT) {
      return user.patientProfile ? [user.patientProfile.id] : [];
    }

    return user.familyMembers.map((member) => member.patientId);
  }

  /**
   * Resolves the primary linked patient id (first approved link).
   *
   * @param userId - User id.
   * @returns Patient profile id or null when none is linked.
   */
  async getLinkedPatientId(userId: string): Promise<string | null> {
    const [primary] = await this.getLinkedPatientIds(userId);
    return primary ?? null;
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
   * - PATIENT  → only for their own profile (and consent not revoked)
   * - FAMILY   → only when linked via an APPROVED FamilyMember request (and consent not revoked)
   * - DOCTOR   → allowed when linked via APPROVED FamilyMember (and consent not revoked)
   *
   * @param user - Authenticated principal.
   * @param patientId - Target patient profile id.
   * @throws ForbiddenException when access is not allowed.
   * @throws NotFoundException when the target patient does not exist.
   */
  async assertPatientAccess(user: AuthenticatedUser, patientId: string): Promise<void> {
    const patient = await this.prisma.patient.findUnique({
      where: { id: patientId },
      select: { id: true, userId: true, consentStatus: true },
    });

    if (!patient) {
      throw new NotFoundException('Patient not found');
    }

    // Consent revoked blocks all access (except patient themselves can still manage their profile)
    if (patient.consentStatus === 'REVOKED' && user.role !== Role.PATIENT) {
      throw new ForbiddenException('Patient has revoked consent for data sharing');
    }

    switch (user.role) {
      case Role.PATIENT:
        if (patient.userId !== user.id) {
          throw new ForbiddenException('You can only access your own data');
        }
        break;
      case Role.FAMILY:
      case Role.DOCTOR: {
        const link = await this.prisma.familyMember.findFirst({
          where: { userId: user.id, patientId, status: LinkStatus.APPROVED },
          select: { id: true },
        });
        if (!link) {
          throw new ForbiddenException('You are not linked to this patient');
        }
        if (user.role === Role.DOCTOR) {
          // Least-privilege: doctors may only access patients they are
          // explicitly linked to. Audit every access for PHI traceability.
          this.logger.warn(
            `Doctor ${user.id} accessed patient ${patientId} data`,
          );
        }
        break;
      }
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
