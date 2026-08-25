import { SetMetadata } from '@nestjs/common';
import { Role } from '@prisma/client';
import { ROLES_KEY } from '../constants/roles.constants';

/**
 * Declares which roles are allowed to access the decorated
 * route handler or controller. Enforced by `RolesGuard`.
 *
 * @param roles - One or more allowed {@link Role} values.
 * @example
 * ```ts
 * @Post()
 * @Roles(Role.FAMILY, Role.DOCTOR)
 * create() { ... }
 * ```
 */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);
