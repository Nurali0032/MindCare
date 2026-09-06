import type { JSX } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';

import { useWanderingSummary, useUpdateRiskLevel } from '../../api/hooks/useDoctor';
import { usePatient } from '../../api/hooks/usePatients';
import { showToast } from '../../components/Toast';
import {
  COLORS,
  CONTENT_MAX_WIDTH,
  FONTS,
  RADIUS,
  SPACING,
  SIZES,
} from '../../constants';
import type { RootStackParamList } from '../../navigation/types';
import type { RiskLevel, WanderingCounts } from '../../types';

type Props = NativeStackScreenProps<RootStackParamList, 'DoctorPatientSummary'>;
const LEVELS: RiskLevel[] = ['LOW', 'MODERATE', 'HIGH'];
const RISK_LABEL_KEYS: Record<RiskLevel, string> = {
  LOW: 'risk.low',
  MODERATE: 'risk.moderate',
  HIGH: 'risk.high',
};

const COUNT_ROWS: Array<{
  key: keyof WanderingCounts;
  labelKey: string;
  color: string;
}> = [
  {
    key: 'zoneExit',
    labelKey: 'doctor.safezone_exits',
    color: COLORS.primary,
  },
  {
    key: 'zoneExitEscalated',
    labelKey: 'doctor.level_2_escalations',
    color: COLORS.danger,
  },
  { key: 'sosTriggered', labelKey: 'doctor.sos_events', color: COLORS.cta },
  {
    key: 'deviceOffline',
    labelKey: 'doctor.device_offline',
    color: COLORS.info,
  },
];

export function DoctorPatientSummaryScreen({ route, navigation }: Props): JSX.Element {
  const { t } = useTranslation();
  const { patientId, patientName } = route.params;
  const patient = usePatient(patientId);
  const summary = useWanderingSummary(patientId);
  const updateRisk = useUpdateRiskLevel();
  const maxWeekly = Math.max(
    1,
    ...(summary.data?.eventsByWeek.map(
      (week) => week.zoneExit + week.zoneExitEscalated + week.sosTriggered,
    ) ?? [1]),
  );

  const setRisk = (riskLevel: RiskLevel): void => {
    updateRisk.mutate(
      { patientId, riskLevel },
      {
        onSuccess: () =>
          showToast(
            t('doctor.risk_updated', { level: t(RISK_LABEL_KEYS[riskLevel]) }),
          ),
        onError: (error) => showToast(error.message),
      },
    );
  };

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <Pressable onPress={() => navigation.goBack()} style={styles.back}>
          <Ionicons name="arrow-back" size={26} color={COLORS.text} />
        </Pressable>
        <View style={styles.headerText}>
          <Text style={styles.title}>
            {patientName || t('care_alert.patient')}
          </Text>
          <Text style={styles.subtitle}>{t('doctor.last_30_days')}</Text>
        </View>
      </View>
      {summary.isLoading ? (
        <View style={styles.state}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : summary.isError ? (
        <View style={styles.state}>
          <Text style={styles.error}>{t('errors.server_error')}</Text>
        </View>
      ) : (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>{t('doctor.risk_level')}</Text>
            <View style={styles.segmented}>
              {LEVELS.map((level) => {
                const selected = patient.data?.riskLevel === level;
                return (
                  <Pressable
                    key={level}
                    disabled={updateRisk.isPending}
                    onPress={() => setRisk(level)}
                    style={[styles.segment, selected && styles.segmentSelected]}
                  >
                    <Text
                      style={[
                        styles.segmentLabel,
                        selected && styles.segmentLabelSelected,
                      ]}
                    >
                      {t(RISK_LABEL_KEYS[level])}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>{t('doctor.event_counts')}</Text>
            {COUNT_ROWS.map((row) => (
              <View key={row.key} style={styles.countRow}>
                <View style={[styles.dot, { backgroundColor: row.color }]} />
                <Text style={styles.countLabel}>{t(row.labelKey)}</Text>
                <Text style={styles.countValue}>
                  {summary.data?.counts[row.key] ?? 0}
                </Text>
              </View>
            ))}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionTitle}>{t('doctor.weekly_frequency')}</Text>
            {(summary.data?.eventsByWeek ?? []).map((week) => {
              const total = week.zoneExit + week.zoneExitEscalated + week.sosTriggered;
              return (
                <View key={week.weekStart} style={styles.weekRow}>
                  <Text style={styles.weekLabel}>{week.weekStart}</Text>
                  <View style={styles.barTrack}>
                    <View
                      style={[styles.bar, { width: `${(total / maxWeekly) * 100}%` }]}
                    />
                  </View>
                  <Text style={styles.weekTotal}>{total}</Text>
                </View>
              );
            })}
            {summary.data?.eventsByWeek.length === 0 && (
              <Text style={styles.empty}>{t('doctor.no_events')}</Text>
            )}
          </View>
        </ScrollView>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: COLORS.background },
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
  headerText: { flex: 1 },
  title: { color: COLORS.text, fontSize: FONTS.XL, fontWeight: 'bold' },
  subtitle: { color: COLORS.textSecondary, fontSize: FONTS.SM },
  content: {
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
    alignSelf: 'center',
    padding: SPACING.LG,
    paddingTop: 0,
  },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.LG,
    padding: SPACING.LG,
    marginBottom: SPACING.MD,
  },
  sectionTitle: {
    color: COLORS.text,
    fontSize: FONTS.LG,
    fontWeight: 'bold',
    marginBottom: SPACING.MD,
  },
  segmented: {
    flexDirection: 'row',
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.MD,
    padding: 3,
  },
  segment: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.SM,
  },
  segmentSelected: { backgroundColor: COLORS.primary },
  segmentLabel: {
    color: COLORS.textSecondary,
    fontSize: FONTS.SM,
    fontWeight: 'bold',
  },
  segmentLabelSelected: { color: COLORS.white },
  countRow: { flexDirection: 'row', alignItems: 'center', minHeight: 42 },
  dot: { width: 10, height: 10, borderRadius: 5, marginRight: SPACING.SM },
  countLabel: { flex: 1, color: COLORS.text, fontSize: FONTS.MD },
  countValue: { color: COLORS.text, fontSize: FONTS.LG, fontWeight: 'bold' },
  weekRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.SM,
    marginBottom: SPACING.SM,
  },
  weekLabel: { width: 82, color: COLORS.textSecondary, fontSize: FONTS.SM },
  barTrack: {
    flex: 1,
    height: 14,
    backgroundColor: COLORS.primarySoft,
    borderRadius: RADIUS.FULL,
    overflow: 'hidden',
  },
  bar: {
    height: '100%',
    backgroundColor: COLORS.primary,
    borderRadius: RADIUS.FULL,
  },
  weekTotal: {
    width: 24,
    color: COLORS.text,
    fontWeight: 'bold',
    textAlign: 'right',
  },
  state: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.XL,
  },
  error: { color: COLORS.danger, textAlign: 'center' },
  empty: { color: COLORS.textSecondary, textAlign: 'center' },
});
