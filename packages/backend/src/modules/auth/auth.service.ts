import {
  ForbiddenException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { randomInt, timingSafeEqual } from 'crypto';
import { Language, Role, User } from '@prisma/client';
import * as bcrypt from 'bcrypt';

import { JwtPayload, JwtRefreshPayload } from '../../common/interfaces/auth.interface';
import { sha256Hex } from '../../common/utils/hash.util';
import { mapPrismaError } from '../../common/utils/prisma-error.util';
import { PrismaService } from '../../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { LoginDto } from './dto/login.dto';
import { RefreshDto } from './dto/refresh.dto';
import { RegisterDto } from './dto/register.dto';

/** Lifetime of a stored OTP code. */
const OTP_TTL_MINUTES = 5;

/** Failed OTP verifications allowed before the code is locked. */
const OTP_MAX_ATTEMPTS = 5;

/** Cooldown (minutes) after the attempt limit is hit — code is locked. */
const OTP_LOCKOUT_MINUTES = 15;

/** Fixed OTP used in non-production environments. */
const DEV_OTP_CODE = '123456';

/** Masks all but the last 4 digits of a phone number for logs. */
function redactPhone(phone: string): string {
  if (phone.length <= 4) {
    return '****';
  }
  return '*'.repeat(phone.length - 4) + phone.slice(-4);
}

/** Freemium plan of the account (billing not wired yet — always free). */
export type UserPlan = 'free' | 'premium';

/** User fields safe to expose to clients (no hashes/tokens). */
export interface SafeUser {
  id: string;
  name: string;
  phone: string;
  role: Role;
  language: Language;
  /** Primary linked patient profile id (own profile for PATIENT). */
  linkedPatientId?: string | null;
  /** Every patient profile id this user can act on. */
  linkedPatientIds?: string[];
  /** Freemium plan — gates premium features client-side. */
  plan?: UserPlan;
  createdAt: Date;
  updatedAt: Date;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export interface AuthResult extends TokenPair {
  user: SafeUser;
}

/**
 * Strips sensitive fields (password hash, tokens, OTP) from a user record.
 *
 * @param user - Raw Prisma `User` entity.
 * @returns Client-safe representation of the user.
 */
export function toSafeUser(user: User): SafeUser {
  return {
    id: user.id,
    name: user.name,
    phone: user.phone,
    role: user.role,
    language: user.language,
    plan: 'free',
    createdAt: user.createdAt,
    updatedAt: user.updatedAt,
  };
}

/**
 * Builds a SafeUser and attaches the patient-profile links
 * (`linkedPatientId` / `linkedPatientIds`) so mobile clients can query
 * data endpoints immediately after login without an extra `/users/me`
 * round-trip.
 *
 * @param user - Raw Prisma `User` entity.
 * @param usersService - Users service resolving approved links.
 * @returns Safe user including linkedPatientId(s) and plan.
 */
export async function toSafeUserWithLinks(
  user: User,
  usersService: UsersService,
): Promise<SafeUser> {
  const linkedPatientIds = await usersService.getLinkedPatientIds(user.id);
  return {
    ...toSafeUser(user),
    linkedPatientIds,
    ...(linkedPatientIds.length > 0 ? { linkedPatientId: linkedPatientIds[0] } : {}),
  };
}

/**
 * Authentication service: registration, SMS-OTP login,
 * JWT issuing with refresh-token rotation and logout.
 */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly usersService: UsersService,
  ) {}

  /**
   * Registers a new user, creates the linked `Patient` profile for
   * PATIENT accounts, and returns an initial token pair.
   *
   * @param dto - Registration payload.
   * @returns Safe user together with access & refresh tokens.
   * @throws ConflictException when the phone number is already taken.
   */
  async register(dto: RegisterDto): Promise<AuthResult> {
    const saltRounds = this.configService.get<number>('BCRYPT_SALT_ROUNDS', 10) ?? 10;
    const passwordHash = dto.password
      ? await bcrypt.hash(dto.password, saltRounds)
      : null;

    // Doctors have clinic-wide data access — self-registration is only
    // allowed in development, or in production behind an explicit flag.
    if (dto.role === Role.DOCTOR && !this.isDoctorSignupAllowed()) {
      throw new ForbiddenException(
        'Doctor accounts are provisioned by clinic administrators',
      );
    }

    try {
      // Atomic: never leave a user row without its patient profile.
      const user = await this.prisma.$transaction(async (tx) => {
        const created = await tx.user.create({
          data: {
            name: dto.name.trim(),
            phone: dto.phone,
            role: dto.role,
            language: dto.language,
            passwordHash,
          },
        });

        // Every patient account gets its care-profile row immediately.
        if (dto.role === Role.PATIENT) {
          await tx.patient.create({ data: { userId: created.id } });
        }

        return created;
      });

      this.logger.log(`Registered new ${dto.role}: ${dto.phone}`);

      const tokens = await this.issueTokenPair(user);
      return { user: await toSafeUserWithLinks(user, this.usersService), ...tokens };
    } catch (error) {
      mapPrismaError(error, {
        P2002: 'User with this phone number already exists',
      });
      throw error;
    }
  }

  /**
   * Generates a one-time code for `phone`, stores its hash with a TTL
   * and delivers it via SMS (Twilio) in production.
   *
   * In development the code is always `1234` and is written to the log:
   * `OTP for +77011234567: 1234`.
   *
   * @param phone - Registered phone number in `+7XXXXXXXXXX` format.
   * @throws NotFoundException when no user exists for the phone number.
   * @throws ServiceUnavailableException when production SMS delivery fails.
   */
  async sendOtp(phone: string): Promise<void> {
    const user = await this.prisma.user.findUnique({ where: { phone } });
    if (!user) {
      // Always behave identically for known/unknown numbers to avoid
      // account enumeration. No SMS is delivered for unknown numbers.
      return;
    }

    const now = Date.now();
    const inLockout =
      user.otpCode == null &&
      user.otpExpiresAt != null &&
      user.otpExpiresAt.getTime() > now;
    if (inLockout) {
      // Within the cooldown window after too many failed attempts:
      // silently ignore to avoid leaking state and to throttle abuse.
      return;
    }

    const hasLiveCode =
      user.otpCode != null &&
      user.otpExpiresAt != null &&
      user.otpExpiresAt.getTime() > now;

    const isProduction = this.isProduction();
    const code = isProduction ? this.generateOtpCode() : DEV_OTP_CODE;

    try {
      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          otpCode: sha256Hex(`${phone}:${code}`),
          otpExpiresAt: new Date(now + OTP_TTL_MINUTES * 60_000),
          // Resending while a code is still valid keeps the attempt
          // counter, so an attacker cannot reset it by requesting a new code.
          otpAttempts: hasLiveCode ? user.otpAttempts : 0,
        },
      });
    } catch (error) {
      mapPrismaError(error);
      throw error;
    }

    if (isProduction) {
      await this.sendSmsViaTwilio(phone, code);
    } else {
      this.logger.log(`OTP sent to ${redactPhone(phone)} (dev mode)`);
    }
  }

  /**
   * Verifies the submitted OTP against the stored hash, clears it and
   * issues a fresh token pair (saving the refresh-token hash).
   *
   * @param dto - Phone + 6-digit code.
   * @returns Safe user together with access & refresh tokens.
   * @throws UnauthorizedException on missing/expired/wrong code.
   */
  async login(dto: LoginDto): Promise<AuthResult> {
    const user = await this.prisma.user.findUnique({
      where: { phone: dto.phone },
    });

    if (!user || !user.otpCode || !user.otpExpiresAt) {
      throw new UnauthorizedException('Invalid verification code');
    }

    if (user.otpExpiresAt.getTime() < Date.now()) {
      throw new UnauthorizedException('Verification code expired');
    }

    // Brute-force protection: a 6-digit code has 1M combinations, and
    // attempts are capped per code. Hitting the limit locks the OTP for
    // a cooldown window so it cannot be brute-forced by requesting new codes.
    if (user.otpAttempts >= OTP_MAX_ATTEMPTS) {
      throw new UnauthorizedException(
        'Too many attempts — request a new verification code',
      );
    }

    const providedHash = Buffer.from(sha256Hex(`${dto.phone}:${dto.otp}`));
    const storedHash = Buffer.from(user.otpCode);

    if (
      providedHash.length !== storedHash.length ||
      !timingSafeEqual(providedHash, storedHash)
    ) {
      const newAttempts = user.otpAttempts + 1;
      if (newAttempts >= OTP_MAX_ATTEMPTS) {
        // Lock the OTP: clear the code and extend the expiry as a cooldown.
        await this.prisma.user
          .update({
            where: { id: user.id },
            data: {
              otpAttempts: newAttempts,
              otpCode: null,
              otpExpiresAt: new Date(Date.now() + OTP_LOCKOUT_MINUTES * 60_000),
            },
          })
          .catch(() => undefined); // never mask the 401 with a DB error
        throw new UnauthorizedException(
          'Too many attempts — please request a new code in a few minutes',
        );
      }
      await this.prisma.user
        .update({
          where: { id: user.id },
          data: { otpAttempts: { increment: 1 } },
        })
        .catch(() => undefined); // never mask the 401 with a DB error
      throw new UnauthorizedException('Invalid verification code');
    }

    try {
      await this.prisma.user.update({
        where: { id: user.id },
        data: { otpCode: null, otpExpiresAt: null, otpAttempts: 0 },
      });
    } catch (error) {
      mapPrismaError(error);
      throw error;
    }

    const tokens = await this.issueTokenPair(user);
    return { user: await toSafeUserWithLinks(user, this.usersService), ...tokens };
  }

  /**
   * Rotates both tokens: verifies the refresh JWT, compares it against
   * the stored sha256 hash and issues a brand-new pair.
   *
   * @param dto - Contains the current refresh token.
   * @returns Safe user together with a fresh access & refresh token pair.
   * @throws UnauthorizedException on invalid/expired/revoked tokens.
   */
  async refresh(dto: RefreshDto): Promise<AuthResult> {
    let payload: JwtRefreshPayload;

    try {
      payload = await this.jwtService.verifyAsync<JwtRefreshPayload>(dto.refreshToken, {
        secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
      });
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    if (payload.type !== 'refresh') {
      throw new UnauthorizedException('Invalid token type');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
    });

    if (!user || !user.refreshToken) {
      throw new UnauthorizedException('Session not found — please sign in again');
    }

    if (sha256Hex(dto.refreshToken) !== user.refreshToken) {
      throw new UnauthorizedException('Refresh token revoked — please sign in again');
    }

    return {
      user: await toSafeUserWithLinks(user, this.usersService),
      ...(await this.issueTokenPair(user)),
    };
  }

  /**
   * Clears the stored refresh-token hash, effectively revoking the session.
   *
   * @param userId - Authenticated user id.
   */
  async logout(userId: string): Promise<void> {
    await this.prisma.user.updateMany({
      where: { id: userId },
      data: { refreshToken: null },
    });
    this.logger.log(`User logged out: ${userId}`);
  }

  /**
   * Signs an access token (short-lived) and a refresh token (long-lived),
   * persists the sha256 hash of the refresh token on the user record and
   * returns both.
   *
   * @param user - The user to issue tokens for.
   * @returns Access + refresh token strings.
   */
  private async issueTokenPair(user: User): Promise<TokenPair> {
    const payload: JwtPayload = {
      sub: user.id,
      phone: user.phone,
      role: user.role,
    };

    const accessToken = await this.jwtService.signAsync(payload, {
      secret: this.configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
      expiresIn: this.configService.get<string>('JWT_ACCESS_EXPIRES', '15m') as string,
    });

    const refreshToken = await this.jwtService.signAsync(
      { ...payload, type: 'refresh' } satisfies JwtRefreshPayload,
      {
        secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
        expiresIn: this.configService.get<string>(
          'JWT_REFRESH_EXPIRES',
          '30d',
        ) as string,
      },
    );

    await this.prisma.user.update({
      where: { id: user.id },
      data: { refreshToken: sha256Hex(refreshToken) },
    });

    return { accessToken, refreshToken };
  }

  /**
   * Generates a cryptographically random 6-digit OTP code.
   * `crypto.randomInt` avoids modulo bias; `padStart` keeps codes
   * below 100000 six digits long (000000–099999 are valid codes).
   */
  private generateOtpCode(): string {
    return String(randomInt(0, 1_000_000)).padStart(6, '0');
  }

  /**
   * Sends an SMS through Twilio's REST API using the platform-native fetch.
   *
   * @param phone - Destination phone number.
   * @param code - 4-digit OTP code.
   * @throws ServiceUnavailableException when credentials are missing or delivery fails.
   */
  private async sendSmsViaTwilio(phone: string, code: string): Promise<void> {
    const accountSid = this.configService.get<string>('TWILIO_ACCOUNT_SID');
    const authToken = this.configService.get<string>('TWILIO_AUTH_TOKEN');
    const fromNumber = this.configService.get<string>('TWILIO_FROM_NUMBER');

    if (!accountSid || !authToken || !fromNumber) {
      this.logger.error(
        'Twilio credentials are not configured — cannot deliver OTP in production',
      );
      throw new ServiceUnavailableException(
        'SMS provider is not configured — contact support',
      );
    }

    const url = `https://api.twilio.com/2010-04-01/Accounts/${accountSid}/Messages.json`;
    const body = new URLSearchParams({
      To: phone,
      From: fromNumber,
      Body: `MindCare KZ: your verification code is ${code}. Valid for ${OTP_TTL_MINUTES} minutes.`,
    });

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: `Basic ${Buffer.from(`${accountSid}:${authToken}`).toString('base64')}`,
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      });

      if (!response.ok) {
        const errorText = await response.text();
        this.logger.error(
          `Twilio SMS delivery failed (${response.status}): ${errorText}`,
        );
        throw new InternalServerErrorException(
          'Failed to send verification code — please retry',
        );
      }

      this.logger.log(`SMS OTP delivered via Twilio to ${phone}`);
    } catch (error) {
      if (error instanceof InternalServerErrorException) throw error;
      this.logger.error(
        `Twilio request error: ${error instanceof Error ? error.message : String(error)}`,
      );
      throw new ServiceUnavailableException(
        'Failed to send verification code — please retry',
      );
    }
  }

  /**
   * @returns True when running with NODE_ENV=production.
   */
  private isProduction(): boolean {
    return this.configService.get<string>('NODE_ENV') === 'production';
  }

  /**
   * Doctor self-registration policy: always allowed outside production;
   * in production requires ALLOW_DOCTOR_SIGNUP=true.
   */
  private isDoctorSignupAllowed(): boolean {
    return (
      !this.isProduction() ||
      this.configService.get<boolean>('ALLOW_DOCTOR_SIGNUP', false)
    );
  }
}
