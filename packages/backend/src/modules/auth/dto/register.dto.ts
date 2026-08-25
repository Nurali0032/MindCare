import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Language, Role } from '@prisma/client';
import {
  IsEnum,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  MinLength,
} from 'class-validator';

/** Kazakhstani mobile number: `+7` followed by exactly 10 digits. */
export const KZ_PHONE_REGEX = /^\+7\d{10}$/;

/**
 * Payload for user registration. After registering, the user
 * receives an OTP (`POST /auth/otp`) and logs in with it.
 */
export class RegisterDto {
  /** Full display name of the user. */
  @ApiProperty({ minLength: 3, maxLength: 64, example: 'Aisultan Nazar' })
  @IsString()
  @MinLength(3, { message: 'Name must be at least 3 characters long' })
  @MaxLength(64)
  name!: string;

  /** Phone number in the format `+7XXXXXXXXXX`. */
  @ApiProperty({
    description: 'Kazakhstani phone number',
    example: '+77011234567',
    pattern: String(KZ_PHONE_REGEX),
  })
  @Matches(KZ_PHONE_REGEX, {
    message: 'Phone must match the pattern +7XXXXXXXXXX',
  })
  phone!: string;

  /** Role assigned to the new account. */
  @ApiProperty({ enum: Role, example: Role.PATIENT })
  @IsEnum(Role)
  role!: Role;

  /** Preferred interface language. */
  @ApiProperty({ enum: Language, example: Language.kk })
  @IsEnum(Language)
  language!: Language;

  /**
   * Optional password (bcrypt-hashed, cost factor from BCRYPT_SALT_ROUNDS).
   * Primary login is OTP-based; a password enables future password login.
   */
  @ApiPropertyOptional({
    minLength: 8,
    maxLength: 72,
    example: 'S3cureP@ss!',
    required: false,
  })
  @IsOptional()
  @IsString()
  @MinLength(8, { message: 'Password must be at least 8 characters long' })
  @MaxLength(72)
  password?: string;
}
