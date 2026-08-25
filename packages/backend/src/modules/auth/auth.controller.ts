import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiProperty, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AuthenticatedUser } from '../../common/interfaces/auth.interface';
import { CurrentUser } from '../../common/decorators/current-user.decorator';
import { JwtAuth } from '../../common/decorators/jwt-auth.decorator';
import { AuthService, AuthResult, TokenPair } from './auth.service';
import { LoginDto } from './dto/login.dto';
import { RefreshDto } from './dto/refresh.dto';
import { RegisterDto } from './dto/register.dto';
import { SendOtpDto } from './dto/send-otp.dto';

class OtpSentResponse {
  @ApiProperty({ example: 'OTP sent' })
  message!: string;
}

/**
 * Authentication endpoints: registration, OTP delivery, OTP login,
 * token refresh and logout.
 */
@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  /**
   * Registers a new account (patient, family member or doctor)
   * and returns an initial JWT pair.
   */
  @Post('register')
  @HttpCode(HttpStatus.CREATED)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({
    summary: 'Register a new user',
    description:
      'Creates the user (and a patient profile for PATIENT role), then returns access & refresh tokens.',
  })
  @ApiOkResponse({ description: 'User registered' })
  async register(@Body() dto: RegisterDto): Promise<AuthResult> {
    return this.authService.register(dto);
  }

  /**
   * Sends a 4-digit SMS code to `phone`.
   * In development the code is always `1234` and printed to logs.
   */
  @Post('otp')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 3, ttl: 60_000 } })
  @ApiOperation({ summary: 'Send an OTP code via SMS' })
  async sendOtp(@Body() dto: SendOtpDto): Promise<OtpSentResponse> {
    await this.authService.sendOtp(dto.phone);
    return { message: 'OTP sent' };
  }

  /** Verifies the OTP and returns the user with a fresh token pair. */
  @Post('login')
  @HttpCode(HttpStatus.OK)
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Login with phone + OTP' })
  async login(@Body() dto: LoginDto): Promise<AuthResult> {
    return this.authService.login(dto);
  }

  /** Exchanges a valid refresh token for a brand-new token pair. */
  @Post('refresh')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: 'Rotate access & refresh tokens' })
  async refresh(@Body() dto: RefreshDto): Promise<TokenPair> {
    return this.authService.refresh(dto);
  }

  /** Revokes the current session (clears the stored refresh token). */
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  @JwtAuth()
  @ApiOperation({ summary: 'Logout and revoke the refresh token' })
  async logout(@CurrentUser() user: AuthenticatedUser): Promise<void> {
    await this.authService.logout(user.id);
  }
}
