import { ApiProperty } from '@nestjs/swagger';
import { IsString, Length } from 'class-validator';
import { KZ_PHONE_REGEX } from './register.dto';

/** Payload for OTP-based login. */
export class LoginDto {
  /** Phone number the OTP was sent to. */
  @ApiProperty({ example: '+77011234567', pattern: String(KZ_PHONE_REGEX) })
  @IsString()
  phone!: string;

  /** 6-digit one-time code received via SMS. */
  @ApiProperty({ minLength: 6, maxLength: 6, example: '123456' })
  @IsString()
  @Length(6, 6, { message: 'OTP must be exactly 6 digits' })
  otp!: string;
}
