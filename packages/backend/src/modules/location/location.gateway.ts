import { Logger, UseGuards } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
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
import { Namespace, Socket } from 'socket.io';

import { Role } from '@prisma/client';
import { AuthenticatedUser } from '../../common/interfaces/auth.interface';
import { extractWsUser } from '../../common/guards/ws-jwt.guard';
import { WsJwtGuard } from '../../common/guards/ws-jwt.guard';
import { createValidationPipe } from '../../common/pipes/validation.pipe';
import { ActivityService } from '../activity/activity.service';
import { PrismaService } from '../../prisma/prisma.service';
import { LocationService } from './location.service';
import { SubscribePatientDto, UpdateLocationDto } from './dto/location.dto';
/** Room name for a patient's live-location broadcast channel. */
export const patientRoom = (patientId: string): string => `patient-${patientId}`;

/**
 * Minimum interval between LOCATION_UPDATE activity events per patient.
 * Live positions still stream to the room on every ping; only the
 * persistent activity feed is throttled to avoid flooding it.
 */
const LOCATION_ACTIVITY_LOG_INTERVAL_MS = 5 * 60 * 1000;

/**
 * Live patient-tracking gateway (namespace `/location`).
 *
 * Clients authenticate by passing a JWT in the handshake:
 * `io('/location', { auth: { token: '<accessToken>' } })`.
 *
 * Events:
 * - client → server: `update-location`   `{ patientId, lat, lng, accuracy? }`
 * - server → room:   `location-updated`  `{ patientId, lat, lng, accuracy, recordedAt }`
 * - client → server: `subscribe-patient` `{ patientId }` (linked family members)
 */
@SkipThrottle()
@WebSocketGateway({
  namespace: '/location',
  cors: { origin: '*', credentials: false },
})
export class LocationGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(LocationGateway.name);

  @WebSocketServer()
  server!: Namespace;

  constructor(
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly locationService: LocationService,
    private readonly activityService: ActivityService,
    private readonly prisma: PrismaService,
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

  /** Logs socket disconnects. */
  handleDisconnect(client: Socket): void {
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
  ): Promise<{ status: string; recordedAt: Date }> {
    const user = this.requireUser(client);

    const patient = await this.prisma.patient.findUnique({
      where: { id: payload.patientId },
      select: { userId: true },
    });

    if (!patient || patient.userId !== user.id) {
      throw new WsException('Forbidden: you may only publish your own location');
    }

    const location = await this.locationService.saveLocation(
      payload.patientId,
      payload.lat,
      payload.lng,
      payload.accuracy,
    );

    // Throttle the activity-feed entry: positions stream live to the room,
    // but writing one ActivityEvent per ping would flood the feed and DB.
    const lastLocationEvent = await this.prisma.activityEvent.findFirst({
      where: { patientId: payload.patientId, type: 'LOCATION_UPDATE' },
      orderBy: { createdAt: 'desc' },
      select: { createdAt: true },
    });

    if (
      !lastLocationEvent ||
      Date.now() - lastLocationEvent.createdAt.getTime() >=
        LOCATION_ACTIVITY_LOG_INTERVAL_MS
    ) {
      await this.activityService.logEvent(
        payload.patientId,
        'LOCATION_UPDATE',
        `Location updated${payload.accuracy ? ` (±${payload.accuracy} m)` : ''}`,
        { lat: payload.lat, lng: payload.lng },
      );
    }

    this.server.to(patientRoom(payload.patientId)).emit('location-updated', {
      patientId: payload.patientId,
      lat: location.lat,
      lng: location.lng,
      accuracy: location.accuracy,
      recordedAt: location.recordedAt,
    });

    return { status: 'ok', recordedAt: location.recordedAt };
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
   * Authorization matrix for live-location access:
   * PATIENT → own profile only; FAMILY → linked patients;
   * DOCTOR → all patients (clinic staff).
   */
  private async canAccessPatient(
    user: AuthenticatedUser,
    patientId: string,
  ): Promise<boolean> {
    switch (user.role) {
      case Role.PATIENT: {
        const own = await this.prisma.patient.findUnique({
          where: { userId: user.id },
          select: { id: true },
        });
        return own?.id === patientId;
      }
      case Role.FAMILY: {
        const link = await this.prisma.familyMember.findFirst({
          where: { userId: user.id, patientId },
          select: { id: true },
        });
        return Boolean(link);
      }
      case Role.DOCTOR:
        return true;
      default:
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
