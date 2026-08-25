import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import { AuthenticatedUser } from '../interfaces/auth.interface';

/**
 * Injects the authenticated user (attached by the JWT strategy)
 * into a route handler parameter.
 *
 * @param data - Optional key of {@link AuthenticatedUser} to extract
 *               (e.g. `'id'`); omit to receive the whole user object.
 * @example
 * ```ts
 * @Get('me')
 * me(@CurrentUser() user: AuthenticatedUser) { ... }
 *
 * @Post('logout')
 * logout(@CurrentUser('id') userId: string) { ... }
 * ```
 */
export const CurrentUser = createParamDecorator(
  (data: keyof AuthenticatedUser | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest();
    const user = request.user as AuthenticatedUser | undefined;
    return data ? user?.[data] : user;
  },
);
