import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';
import { KZ_PHONE_REGEX } from './register.dto';

/** Payload for OTP-based login. */
export class LoginDto {
  /** Phone number the OTP was sent to. */
  @ApiProperty({ example: '+77011234567', pattern: String(KZ_PHONE_REGEX) })
  @IsString()
  phone!: string;

  /** 4-digit one-time code received via SMS. */
  @ApiProperty({ minLength: 4, maxLength: 4, example: '1234' })
  @IsString()
  @Length(4, 4, { message: 'OTP must be exactly 4 digits' })
  otp!: string;
}
