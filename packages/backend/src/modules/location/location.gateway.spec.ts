import { ConsentStatus, Role } from '@prisma/client';
import { WsException } from '@nestjs/websockets';
import type { Queue } from 'bull';
import type { Socket } from 'socket.io';

import { LocationGateway } from './location.gateway';

describe('LocationGateway', () => {
  it('rejects a location write after the patient revokes consent', async () => {
    const prisma = {
      patient: {
        findUnique: jest.fn().mockResolvedValue({
          userId: 'patient-user',
          consentStatus: ConsentStatus.REVOKED,
        }),
      },
      $transaction: jest.fn(),
    };
    const activityService = { logEvent: jest.fn() };
    const safeZoneQueue = { add: jest.fn() };
    const usersService = { assertPatientAccess: jest.fn() };
    const gateway = new LocationGateway(
      {} as never,
      {} as never,
      {} as never,
      activityService as never,
      prisma as never,
      usersService as never,
      safeZoneQueue as unknown as Queue,
    );
    const client = {
      id: 'socket-1',
      data: { user: { id: 'patient-user', role: Role.PATIENT } },
    } as unknown as Socket;

    await expect(
      gateway.handleUpdateLocation(
        {
          patientId: '35a8bd6f-10c2-4c5c-8eb9-a4f6bb4aa3a1',
          latitude: 43.238949,
          longitude: 76.889709,
          accuracy: 12,
        },
        client,
      ),
    ).rejects.toBeInstanceOf(WsException);

    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(activityService.logEvent).not.toHaveBeenCalled();
    expect(safeZoneQueue.add).not.toHaveBeenCalled();
  });
});
