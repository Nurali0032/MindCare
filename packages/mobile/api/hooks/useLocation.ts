import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import * as ExpoLocation from 'expo-location';
import io, { type Socket } from 'socket.io-client';
import { apiClient, getApiErrorMessage } from '../client';
import { useAuthStore } from '../../store/useAuthStore';
import {
  API_URL,
  LOCATION_DISTANCE_METERS,
  LOCATION_HISTORY_HOURS,
  LOCATION_HISTORY_STALE_TIME_MS,
  LOCATION_UPDATE_INTERVAL_MS,
} from '../../constants';
import type { Location } from '../../types';

export interface TrackedLocation {
  latitude: number;
  longitude: number;
  accuracy: number | null;
  timestamp: number;
}

export interface LocationTrackingResult {
  currentLocation: TrackedLocation | null;
  isTracking: boolean;
  error: string | null;
}

interface LocationUpdatePayload extends TrackedLocation {
  patientId: string;
}

export function useLocationTracking(
  patientId: string | undefined,
): LocationTrackingResult {
  const { t } = useTranslation();
  const [currentLocation, setCurrentLocation] =
    useState<TrackedLocation | null>(null);
  const [isTracking, setIsTracking] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!patientId) {
      return undefined;
    }

    let isActive = true;
    let subscription: ExpoLocation.LocationSubscription | null = null;

    const socket: Socket = io(API_URL, {
      auth: { token: useAuthStore.getState().token },
      transports: ['websocket'],
    });

    // Keep the socket's auth token in sync with the store. When the access
    // token is refreshed we re-handshake so the live-tracking connection is
    // never rejected by the server for holding a stale/expired token.
    const unsubscribeToken = useAuthStore.subscribe((state, prev) => {
      if (state.token !== prev.token) {
        socket.auth = { token: state.token };
        if (socket.connected) {
          socket.disconnect();
          socket.connect();
        }
      }
    });

    socket.on('connect', () => {
      socket.emit('subscribe-patient', patientId);
    });

    socket.on('connect_error', () => {
      if (isActive) {
        setError(t('errors.location_connection'));
      }
    });

    const startTracking = async (): Promise<void> => {
      try {
        const permission =
          await ExpoLocation.requestForegroundPermissionsAsync();
        if (!isActive) {
          return;
        }

        if (!permission.granted) {
          setError(t('errors.location_denied'));
          return;
        }

        subscription = await ExpoLocation.watchPositionAsync(
          {
            accuracy: ExpoLocation.LocationAccuracy.High,
            timeInterval: LOCATION_UPDATE_INTERVAL_MS,
            distanceInterval: LOCATION_DISTANCE_METERS,
          },
          (position) => {
            if (!isActive) {
              return;
            }

            const update: TrackedLocation = {
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
              accuracy: position.coords.accuracy ?? null,
              timestamp: position.timestamp,
            };

            setCurrentLocation(update);

            const payload: LocationUpdatePayload = { patientId, ...update };
            socket.emit('update-location', payload);
          },
        );

        if (!isActive) {
          subscription.remove();
          return;
        }

        setIsTracking(true);
      } catch (trackingError) {
        if (isActive) {
          setError(getApiErrorMessage(trackingError));
        }
      }
    };

    void startTracking();

    return () => {
      isActive = false;
      unsubscribeToken();
      socket.disconnect();
      subscription?.remove();
      setIsTracking(false);
      setCurrentLocation(null);
      setError(null);
    };
  }, [patientId, t]);

  return { currentLocation, isTracking, error };
}

export const locationKeys = {
  all: ['location'] as const,
  history: (patientId: string) =>
    [...locationKeys.all, 'history', patientId] as const,
};

export function usePatientLocation(patientId: string | null | undefined) {
  return useQuery<Location[], Error>({
    queryKey: locationKeys.history(patientId ?? ''),
    queryFn: async () => {
      if (!patientId) {
        throw new Error('patientId is required');
      }
      const { data } = await apiClient.get<Location[]>(
        `/location/${patientId}/history`,
        { params: { hours: LOCATION_HISTORY_HOURS } },
      );
      return data;
    },
    enabled: typeof patientId === 'string' && patientId.length > 0,
    staleTime: LOCATION_HISTORY_STALE_TIME_MS,
  });
}
