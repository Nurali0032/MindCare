import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import type { Socket } from 'socket.io';
import { WsException } from '@nestjs/websockets';
import { AuthenticatedUser, JwtPayload } from '../interfaces/auth.interface';

/**
 * Extracts and verifies the JWT from a Socket.io handshake.
 *
 * The token may be provided in (in order of precedence):
 * 1. `handshake.auth.token`
 * 2. `Authorization: Bearer <token>` header
 *
 * @param client - The connecting Socket.io client.
 * @param jwtService - JWT service used for verification.
 * @param configService - Config service providing the access-token secret.
 * @returns The authenticated user, or `null` when the token is missing/invalid.
 */
export async function extractWsUser(
  client: Socket,
  jwtService: JwtService,
  configService: ConfigService,
): Promise<AuthenticatedUser | null> {
  const handshakeToken = client.handshake.auth?.token ?? undefined;
  const header = client.handshake.headers.authorization;
  const bearerToken =
    typeof header === 'string' && header.startsWith('Bearer ')
      ? header.slice('Bearer '.length)
      : undefined;

  const token = handshakeToken || bearerToken;
  if (!token || typeof token !== 'string') {
    return null;
  }

  try {
    const payload = await jwtService.verifyAsync<JwtPayload>(token, {
      secret: configService.getOrThrow<string>('JWT_ACCESS_SECRET'),
    });
    return {
      id: payload.sub,
      phone: payload.phone,
      role: payload.role,
    };
  } catch {
    return null;
  }
}

/**
 * JWT validation guard for WebSocket message handlers.
 * Verifies the handshake token again per-message and exposes
 * the authenticated user via `client.data.user` / `@ConnectedSocket()`.
 */
@Injectable()
export class WsJwtGuard implements CanActivate {
  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
  ) {}

  /** @inheritDoc */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const client = context.switchToWs().getClient<Socket>();
    const user = await extractWsUser(client, this.jwtService, this.configService);

    if (!user) {
      throw new WsException('Unauthorized: missing or invalid token');
    }

    client.data.user = user;
    return true;
  }
}
