import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { Language } from '@prisma/client';
import { IsEnum, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';

/** Payload for updating the authenticated user's own profile. */
export class UpdateUserDto {
  /** New display name. */
  @ApiPropertyOptional({ minLength: 3, maxLength: 64, example: 'Aisultan N.' })
  @IsOptional()
  @IsString()
  @MinLength(3, { message: 'Name must be at least 3 characters long' })
  @MaxLength(64)
  name?: string;

  /** New preferred language. */
  @ApiPropertyOptional({ enum: Language, example: Language.en })
  @IsOptional()
  @IsEnum(Language)
  language?: Language;
}

/** Payload for linking a family member to an existing patient. */
export class LinkPatientDto {
  /** Phone number of the patient account to link with. */
  @ApiProperty({ example: '+77011234567' })
  @IsString()
  patientPhone!: string;
}

/** Payload for registering a Firebase device token for push. */
export class FcmTokenDto {
  /** Firebase Cloud Messaging device token. */
  @ApiProperty({ example: 'fGh1K...device-token...' })
  @IsString()
  fcmToken!: string;
}

/** Re-exported partial type so Swagger documents PATCH /users/me correctly. */
export class UpdateUserPartialDto extends PartialType(UpdateUserDto) {}
