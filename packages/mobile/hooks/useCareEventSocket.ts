import { useEffect } from 'react';
import io from 'socket.io-client';

import { API_URL } from '../constants';
import { useAuthStore } from '../store/useAuthStore';
import {
  type CareNotificationPayload,
  type CareNotificationType,
  normalizeCareSocketPayload,
} from '../services/notifications';

const CARE_EVENT_TYPES: CareNotificationType[] = [
  'SAFEZONE_SOFT_CHECK',
  'ZONE_EXIT',
  'ZONE_EXIT_ESCALATED',
  'DEVICE_OFFLINE',
];

/** Reuses the existing location Socket.io namespace when care events are emitted. */
export function useCareEventSocket(
  enabled: boolean,
  onEvent: (payload: CareNotificationPayload) => void,
): void {
  useEffect(() => {
    if (!enabled) return undefined;

    const { token, user } = useAuthStore.getState();
    const patientIds = Array.isArray(user?.linkedPatientIds)
      ? user.linkedPatientIds.filter(
          (patientId) =>
            typeof patientId === 'string' && patientId.length > 0,
        )
      : typeof user?.linkedPatientId === 'string' && user.linkedPatientId.length > 0
        ? [user.linkedPatientId]
        : [];
    const socket = io(`${API_URL}/location`, {
      auth: { token },
      transports: ['websocket'],
    });

    socket.on('connect', () => {
      for (const patientId of patientIds) {
        socket.emit('subscribe-patient', { patientId });
      }
    });
    for (const type of CARE_EVENT_TYPES) {
      socket.on(type, (data: Record<string, unknown>) => {
        onEvent(normalizeCareSocketPayload(type, data));
      });
    }
    socket.on('care-event', (data: Record<string, unknown>) => {
      const type = data.type;
      if (
        typeof type === 'string' &&
        CARE_EVENT_TYPES.includes(type as CareNotificationType)
      ) {
        onEvent(normalizeCareSocketPayload(type as CareNotificationType, data));
      }
    });

    return () => {
      socket.disconnect();
    };
  }, [enabled, onEvent]);
}
