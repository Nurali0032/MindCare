import { Inject, Logger, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { randomUUID } from 'crypto';
import {
  ConnectedSocket,
  MessageBody,
  OnGatewayConnection,
  OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  WsException,
} from '@nestjs/websockets';
import { SkipThrottle } from '@nestjs/throttler';
import type { Queue } from 'bull';
import { Namespace, Socket } from 'socket.io';

import { ConsentStatus } from '@prisma/client';
import { AuthenticatedUser } from '../../common/interfaces/auth.interface';
import { extractWsUser } from '../../common/guards/ws-jwt.guard';
import { WsJwtGuard } from '../../common/guards/ws-jwt.guard';
import { createValidationPipe } from '../../common/pipes/validation.pipe';
import { ActivityService } from '../activity/activity.service';
import { PrismaService } from '../../prisma/prisma.service';
import { UsersService } from '../users/users.service';
import { LocationService } from './location.service';
import { SubscribePatientDto, UpdateLocationDto } from './dto/location.dto';
import {
  SAFE_ZONE_CHECK_JOB,
  safeZoneCheckJobId,
  SafeZoneCheckJobData,
} from '../safezone/types/safezone.job';
/** Room name for a patient's live-location broadcast channel. */
export const patientRoom = (patientId: string): string => `patient-${patientId}`;

/**
 * Minimum interval between LOCATION_UPDATE activity events per patient.
 * Live positions still stream to the room on every ping; only the
 * persistent activity feed is throttled to avoid flooding it.
 */
const LOCATION_ACTIVITY_LOG_INTERVAL_MS = 5 * 60 * 1000;

/**
 * Minimum interval between `update-location` messages per socket.
 * GPS pings faster than this are dropped with a `rate_limited` ack,
 * protecting the database from a runaway client writing one row
 * per message.
 */
export const LOCATION_MIN_PING_INTERVAL_MS = 1000;

/**
 * Allowed origins for the WebSocket handshake, mirroring the HTTP
 * CORS allow-list (`CORS_ORIGINS`, comma-separated).
 */
const WS_ALLOWED_ORIGINS = (
  process.env.CORS_ORIGINS ??
  'http://localhost:19006,http://localhost:8081,capacitor://localhost'
)
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

/**
 * Live patient-tracking gateway (namespace `/location`).
 *
 * Clients authenticate by passing a JWT in the handshake:
 * `io('/location', { auth: { token: '<accessToken>' } })`.
 *
 * Events:
 * - client → server: `update-location`   `{ patientId, latitude, longitude, accuracy? }`
 * - server → room:   `location-updated`  `{ patientId, latitude, longitude, accuracy, recordedAt }`
 * - client → server: `subscribe-patient` `{ patientId }` (linked family members)
 */
@SkipThrottle()
@WebSocketGateway({
  namespace: '/location',
  cors: { origin: WS_ALLOWED_ORIGINS, credentials: false },
})
export class LocationGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(LocationGateway.name);

  /** Last `update-location` timestamp per socket (rate limiting). */
  private readonly lastPingAt = new Map<string, number>();

  /** Last LOCATION_UPDATE activity-log timestamp per patient (in-memory throttle). */
  private readonly lastActivityLogAt = new Map<string, number>();

  @WebSocketServer()
  server!: Namespace;

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly locationService: LocationService,
    private readonly activityService: ActivityService,
    private readonly prisma: PrismaService,
    private readonly usersService: UsersService,
    @Inject('BullQueue_safezone') private readonly safeZoneQueue: Queue,
  ) {}

  /**
   * Verifies the JWT at handshake time and disconnects unauthorized
   * sockets immediately.
   */
  async handleConnection(client: Socket): Promise<void> {
    const user = await extractWsUser(client, this.jwtService, this.configService);

    if (!user) {
      this.logger.warn(`WS connection rejected (${client.id}): bad token`);
      client.disconnect();
      return;
    }

    client.data.user = user;
    this.logger.log(`WS connected: ${client.id} user=${user.id} role=${user.role}`);
  }

  /** Logs socket disconnects and frees per-socket rate-limit state. */
  handleDisconnect(client: Socket): void {
    this.lastPingAt.delete(client.id);
    this.logger.log(`WS disconnected: ${client.id}`);
  }

  /**
   * Patient device publishes its position. Only the PATIENT owning
   * the profile may broadcast; the update is persisted, logged to the
   * activity feed and broadcast to the `patient-<id>` room.
   *
   * @returns Ack payload with the persisted timestamp.
   */
  @UseGuards(WsJwtGuard)
  @SubscribeMessage('update-location')
  async handleUpdateLocation(
    @MessageBody(createValidationPipe())
    payload: UpdateLocationDto,
    @ConnectedSocket() client: Socket,
  ): Promise<{ status: string; recordedAt?: Date }> {
    const user = this.requireUser(client);

    // Per-socket throttle: at most one persisted ping per second.
    const now = Date.now();
    const lastPing = this.lastPingAt.get(client.id) ?? 0;
    if (now - lastPing < LOCATION_MIN_PING_INTERVAL_MS) {
      return { status: 'rate_limited' };
    }
    this.lastPingAt.set(client.id, now);

    const patient = await this.prisma.patient.findUnique({
      where: { id: payload.patientId },
      select: { userId: true, consentStatus: true },
    });

    if (!patient || patient.userId !== user.id) {
      throw new WsException('Forbidden: you may only publish your own location');
    }
    if (patient.consentStatus === ConsentStatus.REVOKED) {
      throw new WsException(
        'Location tracking is disabled because consent was revoked',
      );
    }

    const recordedAt = new Date();

    // Persist to both Location (latest) and LocationEvent (durable history)
    // Use a transaction for atomicity
    await this.prisma.$transaction(async (tx) => {
      await tx.location.create({
        data: {
          patientId: payload.patientId,
          lat: payload.latitude,
          lng: payload.longitude,
          ...(payload.accuracy !== undefined ? { accuracy: payload.accuracy } : {}),
        },
      });

      await tx.locationEvent.create({
        data: {
          patientId: payload.patientId,
          lat: payload.latitude,
          lng: payload.longitude,
          accuracy: payload.accuracy,
          source: 'GPS',
          recordedAt,
          receivedAt: new Date(),
        },
      });

      // Update lastSeenAt for offline detection
      await tx.patient.update({
        where: { id: payload.patientId },
        data: { lastSeenAt: recordedAt },
      });
    });

    // Throttle the activity-feed entry: positions stream live to the room,
    // but writing one ActivityEvent per ping would flood the feed and DB.
    const lastLogged = this.lastActivityLogAt.get(payload.patientId) ?? 0;
    if (now - lastLogged >= LOCATION_ACTIVITY_LOG_INTERVAL_MS) {
      this.lastActivityLogAt.set(payload.patientId, now);
      await this.activityService.logEvent(
        payload.patientId,
        'LOCATION_UPDATE',
        `Location updated${payload.accuracy ? ` (±${payload.accuracy} m)` : ''}`,
        { latitude: payload.latitude, longitude: payload.longitude },
      );
    }

    // Each ping needs its own payload. Bull preserves an existing job with the
    // same id rather than replacing it, so a per-check id prevents stale GPS
    // data from winning during a burst of updates.
    const checkJobId = safeZoneCheckJobId(payload.patientId, randomUUID());
    await this.safeZoneQueue.add(
      SAFE_ZONE_CHECK_JOB,
      {
        patientId: payload.patientId,
        latitude: payload.latitude,
        longitude: payload.longitude,
        accuracy: payload.accuracy,
        recordedAt: recordedAt.toISOString(),
      } satisfies SafeZoneCheckJobData,
      {
        jobId: checkJobId,
        removeOnComplete: true,
        removeOnFail: 50,
        attempts: 1,
      },
    );

    this.server.to(patientRoom(payload.patientId)).emit('location-updated', {
      patientId: payload.patientId,
      latitude: payload.latitude,
      longitude: payload.longitude,
      accuracy: payload.accuracy,
      recordedAt,
    });

    return { status: 'ok', recordedAt };
  }

  /**
   * Family member subscribes to live locations of a linked patient.
   * PATIENT may subscribe to their own channel; doctors have
   * clinic-wide oversight by design.
   *
   * @returns Ack payload confirming subscription.
   */
  @UseGuards(WsJwtGuard)
  @SubscribeMessage('subscribe-patient')
  async handleSubscribePatient(
    @MessageBody(createValidationPipe())
    payload: SubscribePatientDto,
    @ConnectedSocket() client: Socket,
  ): Promise<{ status: string }> {
    const user = this.requireUser(client);

    const allowed = await this.canAccessPatient(user, payload.patientId);
    if (!allowed) {
      throw new WsException('Forbidden: not linked to this patient');
    }

    await client.join(patientRoom(payload.patientId));
    this.logger.log(`WS ${client.id} joined room ${patientRoom(payload.patientId)}`);

    return { status: 'subscribed' };
  }

  /**
   * Uses the same central authorization and consent-revocation policy as REST
   * patient-data endpoints, so revoked consent also blocks room membership.
   */
  private async canAccessPatient(
    user: AuthenticatedUser,
    patientId: string,
  ): Promise<boolean> {
    try {
      await this.usersService.assertPatientAccess(user, patientId);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Extracts the authenticated user placed on the socket by the
   * handshake check / {@link WsJwtGuard}.
   */
  private requireUser(client: Socket): AuthenticatedUser {
    const user = client.data.user as AuthenticatedUser | undefined;
    if (!user) {
      throw new WsException('Unauthorized');
    }
    return user;
  }
}
