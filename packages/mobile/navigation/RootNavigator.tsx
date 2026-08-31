import type { JSX } from 'react';
import { useCallback, useEffect } from 'react';
import { ActivityIndicator, StatusBar, StyleSheet, Text, View } from 'react-native';
import {
  DefaultTheme,
  NavigationContainer,
  type Theme,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useTranslation } from 'react-i18next';
import { COLORS, FONTS, SPACING } from '../constants';
import { useAuthStore } from '../store/useAuthStore';
import { ToastHost } from '../components/Toast';
import {
  addNotificationTapListener,
  addNotificationReceivedListener,
  type CareNotificationPayload,
  getLastNotificationPayload,
} from '../services/notifications';
import { usePushTokenRegistration } from '../hooks/usePushTokenRegistration';
import { useCareEventSocket } from '../hooks/useCareEventSocket';
import { PatientNavigator } from './PatientNavigator';
import { FamilyNavigator } from './FamilyNavigator';
import { navigationRef } from './navigationRef';
import { LoginScreen } from '../screens/auth/LoginScreen';
import { RegisterScreen } from '../screens/auth/RegisterScreen';
import { PatientSoftNotificationScreen } from '../screens/patient/PatientSoftNotificationScreen';
import { CaregiverAlertScreen } from '../screens/family/CaregiverAlertScreen';
import { SafeZoneSetupScreen } from '../screens/shared/SafeZoneSetupScreen';
import { DoctorDashboardScreen } from '../screens/doctor/DoctorDashboardScreen';
import { DoctorPatientSummaryScreen } from '../screens/doctor/DoctorPatientSummaryScreen';
import type { AuthStackParamList, RootStackParamList } from './types';

const RootStack = createNativeStackNavigator<RootStackParamList>();
const AuthStack = createNativeStackNavigator<AuthStackParamList>();
let pendingNotificationPayload: CareNotificationPayload | null = null;

const navigationTheme: Theme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: COLORS.primary,
    background: COLORS.background,
    card: COLORS.white,
    text: COLORS.text,
    notification: COLORS.cta,
  },
};

function AuthFlow(): JSX.Element {
  return (
    <AuthStack.Navigator screenOptions={{ headerShown: false }}>
      <AuthStack.Screen name="Login" component={LoginScreen} />
      <AuthStack.Screen name="Register" component={RegisterScreen} />
    </AuthStack.Navigator>
  );
}

function SplashScreen(): JSX.Element {
  const { t } = useTranslation();
  return (
    <View style={styles.splash}>
      <Text style={styles.splashTitle}>{t('app_name')}</Text>
      <ActivityIndicator size="large" color={COLORS.primary} />
      <Text style={styles.splashCaption}>{t('common.loading')}</Text>
    </View>
  );
}

function AuthGate(): JSX.Element {
  const token = useAuthStore((state) => state.token);
  const user = useAuthStore((state) => state.user);
  const isAuthenticated = token != null && user != null;
  const role = user?.role ?? null;

  return (
    <RootStack.Navigator screenOptions={{ headerShown: false }}>
      {!isAuthenticated ? (
        <RootStack.Screen name="Auth" component={AuthFlow} />
      ) : role === 'PATIENT' ? (
        <RootStack.Screen name="Patient" component={PatientNavigator} />
      ) : role === 'FAMILY' ? (
        <RootStack.Screen name="Family" component={FamilyNavigator} />
      ) : (
        <RootStack.Screen name="Doctor" component={DoctorDashboardScreen} />
      )}
      {isAuthenticated && (
        <>
          <RootStack.Screen
            name="PatientSoftCheck"
            component={PatientSoftNotificationScreen}
            options={{ presentation: 'modal', headerShown: false }}
          />
          <RootStack.Screen
            name="CaregiverAlert"
            component={CaregiverAlertScreen}
            options={{ headerShown: false }}
          />
          <RootStack.Screen
            name="SafeZoneSetup"
            component={SafeZoneSetupScreen}
            options={{ headerShown: false }}
          />
          <RootStack.Screen
            name="DoctorPatientSummary"
            component={DoctorPatientSummaryScreen}
            options={{ headerShown: false }}
          />
        </>
      )}
    </RootStack.Navigator>
  );
}

function navigateToNotificationTarget(data: CareNotificationPayload): void {
  if (!navigationRef.isReady()) {
    pendingNotificationPayload = data;
    return;
  }
  const route = data.route;
  const { token, user } = useAuthStore.getState();
  if (token == null || user == null) {
    pendingNotificationPayload = data;
    return;
  }
  const patientId =
    typeof data.patientId === 'string'
      ? data.patientId
      : (user.linkedPatientId ?? user.linkedPatientIds?.[0]);

  if (user.role === 'PATIENT' && data.type === 'SAFEZONE_SOFT_CHECK' && patientId) {
    navigationRef.navigate('PatientSoftCheck', {
      patientId,
      exitedAt: typeof data.exitedAt === 'string' ? data.exitedAt : undefined,
    });
    return;
  }
  if (data.type !== undefined && data.type !== 'SAFEZONE_SOFT_CHECK' && patientId) {
    navigationRef.navigate('CaregiverAlert', {
      patientId,
      patientName: typeof data.patientName === 'string' ? data.patientName : undefined,
      eventType: data.type,
      timestamp: typeof data.timestamp === 'string' ? data.timestamp : undefined,
    });
    return;
  }

  if (route !== 'Patient' && route !== 'Family' && route !== 'Auth') return;
  const navigateByName = navigationRef.navigate as unknown as (
    name: keyof RootStackParamList,
    params?: unknown,
  ) => void;
  const screen = typeof data.screen === 'string' ? data.screen : undefined;
  if ((route === 'Patient' || route === 'Family') && screen !== undefined) {
    navigateByName(route, { screen });
    return;
  }
  navigateByName(route);
}

export function RootNavigator(): JSX.Element {
  const hasHydrated = useAuthStore((state) => state.hasHydrated);
  const token = useAuthStore((state) => state.token);
  const user = useAuthStore((state) => state.user);
  const isAuthenticated = token != null && user != null;

  const handleCareEvent = useCallback(
    (payload: CareNotificationPayload) => navigateToNotificationTarget(payload),
    [],
  );

  usePushTokenRegistration(isAuthenticated);
  useCareEventSocket(isAuthenticated, handleCareEvent);

  useEffect(() => {
    if (isAuthenticated && navigationRef.isReady() && pendingNotificationPayload) {
      const payload = pendingNotificationPayload;
      pendingNotificationPayload = null;
      navigateToNotificationTarget(payload);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    const cleanup = addNotificationTapListener(navigateToNotificationTarget);
    const cleanupReceived = addNotificationReceivedListener(
      navigateToNotificationTarget,
    );
    void getLastNotificationPayload()
      .then((data) => {
        if (data !== null) {
          navigateToNotificationTarget(data);
        }
      })
      .catch(() => undefined);
    return () => {
      cleanup();
      cleanupReceived();
    };
  }, []);

  return (
    <>
      <StatusBar barStyle="dark-content" backgroundColor={COLORS.background} />
      {hasHydrated ? (
        <NavigationContainer
          ref={navigationRef}
          theme={navigationTheme}
          onReady={() => {
            if (pendingNotificationPayload) {
              const payload = pendingNotificationPayload;
              pendingNotificationPayload = null;
              navigateToNotificationTarget(payload);
            }
          }}
        >
          <AuthGate />
        </NavigationContainer>
      ) : (
        <SplashScreen />
      )}
      <ToastHost />
    </>
  );
}

const styles = StyleSheet.create({
  splash: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.background,
  },
  splashTitle: {
    fontSize: FONTS.XXL,
    fontWeight: 'bold',
    color: COLORS.primary,
    marginBottom: SPACING.LG,
  },
  splashCaption: {
    fontSize: FONTS.MD,
    color: COLORS.textSecondary,
    marginTop: SPACING.MD,
  },
});
