import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';
import {
  AuthenticatedUser,
  JwtPayload,
} from '../../../common/interfaces/auth.interface';
import { PrismaService } from '../../../prisma/prisma.service';

/** How long a user lookup is cached before re-hitting the database. */
const USER_CACHE_TTL_MS = 30_000;

/**
 * Validates access tokens on every guarded HTTP request.
 *
 * The user record is cached for {@link USER_CACHE_TTL_MS} to avoid one
 * DB round-trip per request. Trade-off: role changes and account
 * deletions take up to 30s to propagate. Swap the Map for Redis when
 * running multiple API instances.
 */
@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy) {
  /** userId → cached user with expiry. */
  private readonly cache = new Map<
    string,
    { user: AuthenticatedUser; expiresAt: number }
  >();

  constructor(
    configService: ConfigService,
    private readonly prisma: PrismaService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
    });
  }

  /**
   * Called by passport after the JWT signature and expiry are verified.
   *
   * @param payload - Decoded access-token payload.
   * @returns The authenticated user attached to `request.user`.
   * @throws UnauthorizedException when the account no longer exists.
   */
  async validate(payload: JwtPayload): Promise<AuthenticatedUser> {
    const now = Date.now();
    const cached = this.cache.get(payload.sub);

    if (cached && cached.expiresAt > now) {
      return cached.user;
    }

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, phone: true, role: true },
    });

    if (!user) {
      this.cache.delete(payload.sub);
      throw new UnauthorizedException('User no longer exists');
    }

    this.cache.set(payload.sub, {
      user,
      expiresAt: now + USER_CACHE_TTL_MS,
    });

    return user;
  }
}
