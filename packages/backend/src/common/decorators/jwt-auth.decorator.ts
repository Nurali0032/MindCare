import { applyDecorators, UseGuards } from '@nestjs/common';
import { ApiBearerAuth } from '@nestjs/swagger';
import { JwtAuthGuard } from '../guards/jwt-auth.guard';
import { RolesGuard } from '../guards/roles.guard';

/**
 * Composite decorator that protects an endpoint with:
 * - JWT authentication (`JwtAuthGuard`)
 * - Role-based authorization (`RolesGuard`, used together with `@Roles()`)
 * - Swagger bearer-auth documentation
 *
 * @example
 * ```ts
 * @Get('me')
 * @JwtAuth()
 * me(@CurrentUser() user: AuthenticatedUser) { ... }
 * ```
 */
export const JwtAuth = (): MethodDecorator & ClassDecorator =>
  applyDecorators(UseGuards(JwtAuthGuard, RolesGuard), ApiBearerAuth('access-token'));
