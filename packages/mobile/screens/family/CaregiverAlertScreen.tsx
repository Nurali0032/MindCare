import type { JSX } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import MapView from 'react-native-maps';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';

import { usePatient } from '../../api/hooks/usePatients';
import { usePatientLocation } from '../../api/hooks/useLocation';
import { PatientLocationMarker } from '../../components/PatientLocationMarker';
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

type Props = NativeStackScreenProps<RootStackParamList, 'CaregiverAlert'>;

export function CaregiverAlertScreen({ route, navigation }: Props): JSX.Element {
  const { t, i18n } = useTranslation();
  const { patientId, patientName, eventType, timestamp } = route.params;
  const patient = usePatient(patientId);
  const locations = usePatientLocation(patientId);
  const latest = locations.data?.[locations.data.length - 1];
  const offline = eventType === 'DEVICE_OFFLINE';
  const role = useAuthStore((state) => state.user?.role);
  const locale =
    i18n.resolvedLanguage === 'kk'
      ? 'kk-KZ'
      : i18n.resolvedLanguage === 'ru'
        ? 'ru-RU'
        : 'en-GB';
  const level =
    eventType === 'ZONE_EXIT_ESCALATED'
      ? t('care_alert.level_2')
      : t('care_alert.level_1');

  return (
    <SafeAreaView style={[styles.screen, offline && styles.offlineScreen]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Pressable onPress={() => navigation.goBack()} style={styles.closeButton}>
          <Ionicons name="close" size={28} color={COLORS.text} />
        </Pressable>
        <View style={[styles.alertCard, offline && styles.offlineCard]}>
          <Ionicons
            name={offline ? 'cloud-offline-outline' : 'warning-outline'}
            size={54}
            color={offline ? COLORS.info : COLORS.danger}
          />
          <Text style={styles.title}>
            {offline ? t('care_alert.device_offline') : level}
          </Text>
          <Text style={styles.patientName}>
            {patientName ?? patient.data?.name ?? t('care_alert.patient')}
          </Text>
          <Text style={styles.timestamp}>
            {new Date(timestamp ?? Date.now()).toLocaleString(locale)}
          </Text>
          {offline && (
            <Text style={styles.offlineCopy}>
              {t('care_alert.offline_explanation')}
            </Text>
          )}
        </View>

        {!offline && latest && (
          <View style={styles.mapCard}>
            <MapView
              style={styles.map}
              initialRegion={{
                latitude: latest.latitude,
                longitude: latest.longitude,
                latitudeDelta: REGION_LATITUDE_DELTA,
                longitudeDelta: REGION_LONGITUDE_DELTA,
              }}
            >
              <PatientLocationMarker
                latitude={latest.latitude}
                longitude={latest.longitude}
              />
            </MapView>
            <Text style={styles.mapCaption}>
              {t('care_alert.last_update', {
                time: new Date(latest.recordedAt).toLocaleString(locale),
              })}
            </Text>
          </View>
        )}

        {!offline && (
          <Pressable
            onPress={() => {
              if (role === 'FAMILY') {
                navigation.navigate('Family', { screen: 'Dashboard' });
              } else {
                navigation.goBack();
              }
            }}
            style={styles.primaryButton}
          >
            <Text style={styles.primaryLabel}>
              {role === 'FAMILY'
                ? t('care_alert.open_live_location')
                : t('care_alert.back_to_dashboard')}
            </Text>
          </Pressable>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFF4F4' },
  offlineScreen: { backgroundColor: '#EEF5F8' },
  content: {
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
    alignSelf: 'center',
    padding: SPACING.LG,
  },
  closeButton: {
    alignSelf: 'flex-end',
    minWidth: SIZES.TOUCH_TARGET_MIN,
    minHeight: SIZES.TOUCH_TARGET_MIN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  alertCard: {
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.LG,
    borderWidth: 2,
    borderColor: COLORS.danger,
    padding: SPACING.XL,
  },
  offlineCard: { borderColor: COLORS.info },
  title: {
    color: COLORS.text,
    fontSize: FONTS.XL,
    fontWeight: 'bold',
    marginTop: SPACING.MD,
  },
  patientName: {
    color: COLORS.text,
    fontSize: FONTS.LG,
    fontWeight: '600',
    marginTop: SPACING.SM,
  },
  timestamp: {
    color: COLORS.textSecondary,
    fontSize: FONTS.SM,
    marginTop: SPACING.XS,
  },
  offlineCopy: {
    color: COLORS.info,
    fontSize: FONTS.MD,
    textAlign: 'center',
    lineHeight: 24,
    marginTop: SPACING.LG,
  },
  mapCard: {
    height: MAP_HEIGHT + 42,
    marginTop: SPACING.LG,
    borderRadius: RADIUS.LG,
    overflow: 'hidden',
    backgroundColor: COLORS.white,
  },
  map: { flex: 1 },
  mapCaption: {
    color: COLORS.textSecondary,
    fontSize: FONTS.SM,
    padding: SPACING.SM,
  },
  primaryButton: {
    minHeight: SIZES.TOUCH_TARGET_MIN,
    marginTop: SPACING.LG,
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.MD,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryLabel: {
    color: COLORS.white,
    fontSize: FONTS.BUTTON,
    fontWeight: 'bold',
  },
});
