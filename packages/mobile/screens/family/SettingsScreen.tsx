import type { JSX } from 'react';
import { useCallback } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import { useQueryClient } from '@tanstack/react-query';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  COLORS,
  CONTENT_MAX_WIDTH,
  FONTS,
  PLAN_PRICE,
  RADIUS,
  SPACING,
  SIZES,
} from '../../constants';
import { useAuthStore } from '../../store/useAuthStore';
import { unregisterPushTokenOnBackend } from '../../api/push';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { LanguageSelector } from '../../components/LanguageSelector';
import type { UserRole } from '../../types';
import type { FamilyTabParamList } from '../../navigation/types';

const ROLE_LABEL_KEYS: Record<UserRole, string> = {
  PATIENT: 'auth.role_patient',
  FAMILY: 'auth.role_family',
  DOCTOR: 'auth.role_doctor',
};

type SettingsScreenProps = BottomTabScreenProps<FamilyTabParamList, 'Settings'>;

export function SettingsScreen(_props: SettingsScreenProps): JSX.Element {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const logout = useAuthStore((state) => state.logout);

  const handleLogout = useCallback(() => {
    Alert.alert(
      t('settings.logout'),
      user?.name,
      [
        { text: t('actions.cancel'), style: 'cancel' },
        {
          text: t('settings.logout'),
          style: 'destructive',
          onPress: () => {
            void unregisterPushTokenOnBackend().catch(() => undefined);
            logout();
            void queryClient.clear();
          },
        },
      ],
      { cancelable: true },
    );
  }, [t, user?.name, logout, queryClient]);

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <Text style={styles.header}>{t('screens.settings')}</Text>
      <ErrorBoundary>
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
        >
          <View style={styles.card}>
            <Text style={styles.userName}>{user?.name}</Text>
            {user != null && (
              <Text style={styles.userRole}>{t(ROLE_LABEL_KEYS[user.role])}</Text>
            )}
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionLabel}>{t('settings.language')}</Text>
            <LanguageSelector />
          </View>

          <View style={styles.card}>
            <Text style={styles.sectionLabel}>{t('app_name')}</Text>
            <Text style={styles.planText}>
              {t('settings.plan', { price: PLAN_PRICE })}
            </Text>
          </View>

          <Pressable
            onPress={handleLogout}
            style={({ pressed }) => [
              styles.logoutButton,
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel={t('settings.logout')}
          >
            <Text style={styles.logoutLabel}>{t('settings.logout')}</Text>
          </Pressable>
        </ScrollView>
      </ErrorBoundary>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: SPACING.LG,
    paddingTop: SPACING.XS,
    alignSelf: 'center',
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
  },
  header: {
    fontSize: FONTS.XL,
    fontWeight: 'bold',
    color: COLORS.text,
    paddingHorizontal: SPACING.LG,
    paddingTop: SPACING.XL,
    paddingBottom: SPACING.MD,
    alignSelf: 'center',
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
  },
  card: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.LG,
    padding: SPACING.LG,
    marginBottom: SPACING.MD,
  },
  userName: {
    fontSize: FONTS.LG,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  userRole: {
    marginTop: SPACING.XS,
    fontSize: FONTS.SM,
    color: COLORS.textSecondary,
  },
  sectionLabel: {
    fontSize: FONTS.MD,
    fontWeight: 'bold',
    color: COLORS.textSecondary,
    marginBottom: SPACING.SM,
  },
  planText: {
    fontSize: FONTS.MD,
    color: COLORS.text,
  },
  logoutButton: {
    minHeight: SIZES.TOUCH_TARGET_MIN,
    borderRadius: RADIUS.MD,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.danger,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.LG,
    paddingVertical: SPACING.MD,
    backgroundColor: COLORS.white,
  },
  pressed: {
    opacity: 0.85,
  },
  logoutLabel: {
    color: COLORS.danger,
    fontSize: FONTS.BUTTON,
    fontWeight: 'bold',
  },
});
