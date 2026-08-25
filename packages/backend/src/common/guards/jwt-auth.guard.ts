import { Injectable } from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * Passport-based guard validating the `Authorization: Bearer <token>`
 * header using {@link JwtStrategy}. On success the authenticated user
 * is attached to `request.user`.
 */
@Injectable()
export class JwtAuthGuard extends AuthGuard('jwt') {}
