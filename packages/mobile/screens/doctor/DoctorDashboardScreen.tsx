import type { JSX } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import Ionicons from '@expo/vector-icons/Ionicons';

import { usePatients } from '../../api/hooks/usePatients';
import { unregisterPushTokenOnBackend } from '../../api/push';
import { useAuthStore } from '../../store/useAuthStore';
import { navigationRef } from '../../navigation/navigationRef';
import {
  COLORS,
  CONTENT_MAX_WIDTH,
  FONTS,
  RADIUS,
  SPACING,
  SIZES,
} from '../../constants';
import type { Patient, RiskLevel } from '../../types';

const RISK_COLORS: Record<RiskLevel, string> = {
  LOW: COLORS.accent,
  MODERATE: COLORS.cta,
  HIGH: COLORS.danger,
};

export function DoctorDashboardScreen(): JSX.Element {
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);
  const queryClient = useQueryClient();
  const patientIds =
    user?.linkedPatientIds ?? (user?.linkedPatientId ? [user.linkedPatientId] : []);
  const patients = usePatients(patientIds);

  const handleLogout = (): void => {
    void unregisterPushTokenOnBackend().catch(() => undefined);
    logout();
    void queryClient.clear();
  };

  const renderPatient = ({ item }: { item: Patient }): JSX.Element => (
    <Pressable
      onPress={() =>
        navigationRef.navigate('DoctorPatientSummary', {
          patientId: item.id,
          patientName: item.name,
        })
      }
      style={styles.patientCard}
    >
      <View style={styles.avatar}>
        <Ionicons name="person" size={24} color={COLORS.primary} />
      </View>
      <View style={styles.patientInfo}>
        <Text style={styles.patientName}>{item.name || 'Patient'}</Text>
        <Text style={styles.patientCaption}>Wandering summary</Text>
      </View>
      <View
        style={[styles.riskBadge, { backgroundColor: RISK_COLORS[item.riskLevel] }]}
      >
        <Text style={styles.riskText}>{item.riskLevel}</Text>
      </View>
      <Ionicons name="chevron-forward" size={22} color={COLORS.textSecondary} />
    </Pressable>
  );

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.header}>
        <View>
          <Text style={styles.title}>Doctor dashboard</Text>
          <Text style={styles.subtitle}>Approved patients</Text>
        </View>
        <Pressable onPress={handleLogout} style={styles.logout}>
          <Ionicons name="log-out-outline" size={26} color={COLORS.danger} />
        </Pressable>
      </View>
      {patients.isLoading ? (
        <View style={styles.state}>
          <ActivityIndicator size="large" color={COLORS.primary} />
        </View>
      ) : patients.isError ? (
        <View style={styles.state}>
          <Text style={styles.error}>{patients.error.message}</Text>
        </View>
      ) : (
        <FlatList
          data={patients.data ?? []}
          keyExtractor={(patient: Patient) => patient.id}
          renderItem={renderPatient}
          contentContainerStyle={styles.list}
          ListEmptyComponent={
            <Text style={styles.empty}>No approved patients yet.</Text>
          }
        />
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
    justifyContent: 'space-between',
    padding: SPACING.LG,
  },
  title: { color: COLORS.text, fontSize: FONTS.XL, fontWeight: 'bold' },
  subtitle: {
    color: COLORS.textSecondary,
    fontSize: FONTS.SM,
    marginTop: SPACING.XS,
  },
  logout: {
    width: SIZES.TOUCH_TARGET_MIN,
    height: SIZES.TOUCH_TARGET_MIN,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
    alignSelf: 'center',
    padding: SPACING.LG,
    paddingTop: 0,
  },
  patientCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.SM,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.LG,
    padding: SPACING.MD,
    marginBottom: SPACING.SM,
  },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  patientInfo: { flex: 1 },
  patientName: { color: COLORS.text, fontSize: FONTS.MD, fontWeight: 'bold' },
  patientCaption: {
    color: COLORS.textSecondary,
    fontSize: FONTS.SM,
    marginTop: 2,
  },
  riskBadge: {
    borderRadius: RADIUS.FULL,
    paddingHorizontal: SPACING.SM,
    paddingVertical: SPACING.XS,
  },
  riskText: { color: COLORS.white, fontSize: 11, fontWeight: 'bold' },
  state: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.XL,
  },
  error: { color: COLORS.danger, textAlign: 'center' },
  empty: {
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginTop: SPACING.XL,
  },
});
