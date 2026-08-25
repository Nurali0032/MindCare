import { ApiProperty } from '@nestjs/swagger';
import { Matches } from 'class-validator';
import { KZ_PHONE_REGEX } from './register.dto';

/** Payload requesting an OTP to be sent via SMS. */
export class SendOtpDto {
  /** Phone number to send the OTP to. */
  @ApiProperty({ example: '+77011234567', pattern: String(KZ_PHONE_REGEX) })
  @Matches(KZ_PHONE_REGEX, {
    message: 'Phone must match the pattern +7XXXXXXXXXX',
  })
  phone!: string;
}
