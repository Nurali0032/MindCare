import { ApiProperty } from '@nestjs/swagger';
import { IsJWT } from 'class-validator';

/** Payload for rotating an expired access token. */
export class RefreshDto {
  /** Valid refresh token issued by `/auth/login` or `/auth/refresh`. */
  @ApiProperty({ example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' })
  @IsJWT({ message: 'refreshToken must be a valid JWT' })
  refreshToken!: string;
}
