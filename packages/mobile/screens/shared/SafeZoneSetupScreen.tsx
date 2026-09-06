import type { JSX } from 'react';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  type GestureResponderEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import MapView, { Circle, Marker, type MapPressEvent } from 'react-native-maps';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import * as ExpoLocation from 'expo-location';

import { useSafeZone, useSaveSafeZone } from '../../api/hooks/useSafeZone';
import { usePatientLocation } from '../../api/hooks/useLocation';
import { showToast } from '../../components/Toast';
import {
  COLORS,
  CONTENT_MAX_WIDTH,
  FONTS,
  MAP_HEIGHT,
  RADIUS,
  REGION_LATITUDE_DELTA,
  REGION_LONGITUDE_DELTA,
  SPACING,
  SIZES,
} from '../../constants';
import type { RootStackParamList } from '../../navigation/types';
import { useAuthStore } from '../../store/useAuthStore';
import { radiusFromTrackPageX } from '../../utils/safezoneSlider';

type Props = NativeStackScreenProps<RootStackParamList, 'SafeZoneSetup'>;
const MIN_RADIUS = 50;
const MAX_RADIUS = 2000;
const DEFAULT_RADIUS = 500;
const DEFAULT_CENTER = {
  latitude: 51.1694,
  longitude: 71.4491,
};

export function SafeZoneSetupScreen({ route, navigation }: Props): JSX.Element {
  const { t } = useTranslation();
  const { patientId } = route.params;
  const role = useAuthStore((state) => state.user?.role);
  const zone = useSafeZone(patientId);
  const locations = usePatientLocation(patientId);
  const save = useSaveSafeZone();
  const latest = locations.data?.[locations.data.length - 1];
  const [center, setCenter] = useState(DEFAULT_CENTER);
  const [radius, setRadius] = useState(DEFAULT_RADIUS);
  const hasInitializedRef = useRef(false);
  const hasUnsavedEditsRef = useRef(false);
  const sliderTrackWidthRef = useRef(1);

  useEffect(() => {
    if (
      hasInitializedRef.current ||
      hasUnsavedEditsRef.current ||
      zone.isLoading ||
      zone.isFetching ||
      locations.isLoading ||
      locations.isFetching
    ) {
      return undefined;
    }

    if (zone.data) {
      setCenter({
        latitude: zone.data.centerLat,
        longitude: zone.data.centerLng,
      });
      setRadius(zone.data.radiusMeters);
      hasInitializedRef.current = true;
      return undefined;
    }

    let cancelled = false;
    const initializeNewZone = async (): Promise<void> => {
      let initialCenter = latest
        ? { latitude: latest.latitude, longitude: latest.longitude }
        : DEFAULT_CENTER;

      // A patient creating their first zone should start at the device's
      // current position. Caregivers must use the patient's recorded position,
      // not the caregiver device's GPS location.
      if (role === 'PATIENT') {
        try {
          const currentPermission =
            await ExpoLocation.getForegroundPermissionsAsync();
          const permission = currentPermission.granted
            ? currentPermission
            : await ExpoLocation.requestForegroundPermissionsAsync();
          if (permission.granted) {
            const current = await ExpoLocation.getCurrentPositionAsync({
              accuracy: ExpoLocation.LocationAccuracy.Balanced,
            });
            initialCenter = {
              latitude: current.coords.latitude,
              longitude: current.coords.longitude,
            };
          }
        } catch {
          // The latest backend location (or Almaty fallback) remains usable.
        }
      }

      if (cancelled || hasUnsavedEditsRef.current) {
        return;
      }
      setCenter(initialCenter);
      setRadius(DEFAULT_RADIUS);
      hasInitializedRef.current = true;
    };

    void initializeNewZone();
    return () => {
      cancelled = true;
    };
  }, [
    latest,
    locations.isFetching,
    locations.isLoading,
    role,
    zone.data,
    zone.isFetching,
    zone.isLoading,
  ]);

  const updateCenter = (nextCenter: typeof center): void => {
    hasUnsavedEditsRef.current = true;
    setCenter(nextCenter);
  };

  const updateRadius = (nextRadius: number): void => {
    hasUnsavedEditsRef.current = true;
    setRadius(nextRadius);
  };

  const applyRadiusFromTrackX = (trackX: number): void => {
    updateRadius(
      radiusFromTrackPageX(
        trackX,
        0,
        sliderTrackWidthRef.current,
        MIN_RADIUS,
        MAX_RADIUS,
        10,
      ),
    );
  };

  const handleSliderGesture = (event: GestureResponderEvent): void => {
    applyRadiusFromTrackX(event.nativeEvent.locationX);
  };

  const mapCenter =
    Number.isFinite(center.latitude) && Number.isFinite(center.longitude)
      ? center
      : DEFAULT_CENTER;
  const circleRadius = Number.isFinite(radius)
    ? Math.min(MAX_RADIUS, Math.max(MIN_RADIUS, radius))
    : DEFAULT_RADIUS;

  const saveZone = (): void => {
    save.mutate(
      {
        patientId,
        centerLat: center.latitude,
        centerLng: center.longitude,
        radiusMeters: radius,
        name: zone.data?.name ?? t('safezone.default_name'),
        existing: zone.data !== null && zone.data !== undefined,
      },
      {
        onSuccess: () => {
          showToast(t('safezone.saved'));
          navigation.goBack();
        },
        onError: (error) => showToast(error.message),
      },
    );
  };

  if (zone.isLoading || locations.isLoading) {
    return (
      <SafeAreaView style={styles.state}>
        <ActivityIndicator size="large" color={COLORS.primary} />
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.back}>
          <Ionicons name="arrow-back" size={26} color={COLORS.text} />
        </Pressable>
        <View>
          <Text style={styles.title}>{t('safezone.setup_title')}</Text>
          <Text style={styles.subtitle}>{t('safezone.setup_hint')}</Text>
        </View>
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.mapCard}>
          <MapView
            style={styles.map}
            region={{
              ...mapCenter,
              latitudeDelta: REGION_LATITUDE_DELTA,
              longitudeDelta: REGION_LONGITUDE_DELTA,
            }}
            onPress={(event: MapPressEvent) =>
              updateCenter(event.nativeEvent.coordinate)
            }
          >
            <Circle
              center={mapCenter}
              radius={circleRadius}
              fillColor="rgba(19, 23, 234, 0.12)"
              strokeColor={COLORS.primary}
              strokeWidth={2}
              zIndex={1}
            />
            <Marker
              draggable
              coordinate={mapCenter}
              zIndex={2}
              onDragEnd={(event) => updateCenter(event.nativeEvent.coordinate)}
            />
          </MapView>
        </View>

        <View style={styles.card}>
          <View style={styles.radiusRow}>
            <Text style={styles.sectionTitle}>{t('safezone.radius')}</Text>
            <Text style={styles.radiusValue}>
              {t('units.meters', { value: radius })}
            </Text>
          </View>
          <View
            style={styles.sliderTrack}
            onLayout={(event) => {
              sliderTrackWidthRef.current = Math.max(
                event.nativeEvent.layout.width,
                1,
              );
            }}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderGrant={handleSliderGesture}
            onResponderMove={handleSliderGesture}
            onResponderTerminationRequest={() => false}
            accessibilityRole="adjustable"
            accessibilityLabel={t('safezone.radius')}
            accessibilityValue={{ min: MIN_RADIUS, max: MAX_RADIUS, now: radius }}
          >
            <View
              pointerEvents="none"
              style={[
                styles.sliderFill,
                {
                  width: `${((radius - MIN_RADIUS) / (MAX_RADIUS - MIN_RADIUS)) * 100}%`,
                },
              ]}
            />
            <View
              pointerEvents="none"
              style={[
                styles.sliderThumb,
                {
                  left: `${((radius - MIN_RADIUS) / (MAX_RADIUS - MIN_RADIUS)) * 100}%`,
                },
              ]}
            />
          </View>
          <View style={styles.sliderLabels}>
            <Text style={styles.hint}>{t('units.meters', { value: 50 })}</Text>
            <Text style={styles.hint}>{t('units.kilometers', { value: 2 })}</Text>
          </View>
          <View style={styles.adjustRow}>
            <Pressable
              onPress={() => updateRadius(Math.max(MIN_RADIUS, radius - 50))}
              style={styles.adjustButton}
            >
              <Text style={styles.adjustLabel}>
                − {t('units.meters', { value: 50 })}
              </Text>
            </Pressable>
            <Pressable
              onPress={() => updateRadius(Math.min(MAX_RADIUS, radius + 50))}
              style={styles.adjustButton}
            >
              <Text style={styles.adjustLabel}>
                + {t('units.meters', { value: 50 })}
              </Text>
            </Pressable>
          </View>
        </View>

        <Pressable
          disabled={save.isPending}
          onPress={saveZone}
          style={styles.saveButton}
          accessibilityRole="button"
          accessibilityLabel={t('safezone.save')}
        >
          {save.isPending ? (
            <ActivityIndicator color={COLORS.white} />
          ) : (
            <Text style={styles.saveLabel}>{t('safezone.save')}</Text>
          )}
        </Pressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
  state: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.background,
  },
  header: {
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    padding: SPACING.LG,
  },
  back: {
    width: SIZES.TOUCH_TARGET_MIN,
    height: SIZES.TOUCH_TARGET_MIN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { color: COLORS.text, fontSize: FONTS.XL, fontWeight: 'bold' },
  subtitle: { color: COLORS.textSecondary, fontSize: FONTS.SM },
  content: {
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
    alignSelf: 'center',
    padding: SPACING.LG,
    paddingTop: 0,
  },
  mapCard: {
    height: MAP_HEIGHT + 80,
    borderRadius: RADIUS.LG,
    overflow: 'hidden',
    backgroundColor: COLORS.white,
  },
  map: { flex: 1 },
  card: {
    marginTop: SPACING.MD,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.LG,
    padding: SPACING.LG,
  },
  radiusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  sectionTitle: { color: COLORS.text, fontSize: FONTS.LG, fontWeight: 'bold' },
  radiusValue: {
    color: COLORS.primary,
    fontSize: FONTS.LG,
    fontWeight: 'bold',
  },
  sliderTrack: {
    height: 12,
    borderRadius: RADIUS.FULL,
    backgroundColor: COLORS.primarySoft,
    marginTop: SPACING.XL,
    justifyContent: 'center',
  },
  sliderFill: {
    height: 12,
    borderRadius: RADIUS.FULL,
    backgroundColor: COLORS.primary,
  },
  sliderThumb: {
    position: 'absolute',
    width: 26,
    height: 26,
    marginLeft: -13,
    borderRadius: 13,
    backgroundColor: COLORS.white,
    borderWidth: 3,
    borderColor: COLORS.primary,
  },
  sliderLabels: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: SPACING.SM,
  },
  hint: { color: COLORS.textSecondary, fontSize: FONTS.SM },
  adjustRow: { flexDirection: 'row', gap: SPACING.SM, marginTop: SPACING.MD },
  adjustButton: {
    flex: 1,
    minHeight: 44,
    borderRadius: RADIUS.MD,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  adjustLabel: { color: COLORS.primary, fontWeight: 'bold' },
  saveButton: {
    minHeight: SIZES.TOUCH_TARGET_MIN,
    marginTop: SPACING.LG,
    borderRadius: RADIUS.MD,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  saveLabel: {
    color: COLORS.white,
    fontSize: FONTS.BUTTON,
    fontWeight: 'bold',
  },
});
