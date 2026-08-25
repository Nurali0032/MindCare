import type { JSX } from 'react';
import { useEffect } from 'react';
import {
  ActivityIndicator,
  StatusBar,
  StyleSheet,
  Text,
  View,
} from 'react-native';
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
  getLastNotificationPayload,
} from '../services/notifications';
import { usePushTokenRegistration } from '../hooks/usePushTokenRegistration';
import { PatientNavigator } from './PatientNavigator';
import { FamilyNavigator } from './FamilyNavigator';
import { navigationRef } from './navigationRef';
import { LoginScreen } from '../screens/auth/LoginScreen';
import { RegisterScreen } from '../screens/auth/RegisterScreen';
import type { AuthStackParamList, RootStackParamList } from './types';

const RootStack = createNativeStackNavigator<RootStackParamList>();
const AuthStack = createNativeStackNavigator<AuthStackParamList>();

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
      ) : (
        <RootStack.Screen name="Family" component={FamilyNavigator} />
      )}
    </RootStack.Navigator>
  );
}

function navigateToNotificationTarget(data: Record<string, unknown>): void {
  const route = data.route;
  if (typeof route !== 'string') {
    return;
  }
  const { token, user } = useAuthStore.getState();
  if (token == null || user == null) {
    return;
  }
  if (route !== 'Patient' && route !== 'Family' && route !== 'Auth') {
    return;
  }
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

  usePushTokenRegistration(isAuthenticated);

  useEffect(() => {
    const cleanup = addNotificationTapListener(navigateToNotificationTarget);
    void getLastNotificationPayload()
      .then((data) => {
        if (data !== null) {
          navigateToNotificationTarget(data);
        }
      })
      .catch(() => undefined);
    return cleanup;
  }, []);

  return (
    <>
      <StatusBar
        barStyle="dark-content"
        backgroundColor={COLORS.background}
      />
      {hasHydrated ? (
        <NavigationContainer ref={navigationRef} theme={navigationTheme}>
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
