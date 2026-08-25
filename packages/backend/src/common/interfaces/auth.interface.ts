import { Role } from '@prisma/client';

/**
 * Minimal authenticated user payload attached to `request.user`
 * by the JWT strategy after successful token validation.
 */
export interface AuthenticatedUser {
  id: string;
  phone: string;
  role: Role;
}

/** Shape of the JWT access-token payload. */
export interface JwtPayload {
  sub: string;
  phone: string;
  role: Role;
}

/** Shape of the JWT refresh-token payload. */
export interface JwtRefreshPayload extends JwtPayload {
  type: 'refresh';
}
