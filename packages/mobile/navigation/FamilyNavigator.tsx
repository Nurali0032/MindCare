import type { JSX } from 'react';
import { useMemo } from 'react';
import {
  createBottomTabNavigator,
  type BottomTabNavigationOptions,
} from '@react-navigation/bottom-tabs';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, FONTS, SPACING, SIZES } from '../constants';
import { DashboardScreen } from '../screens/family/DashboardScreen';
import { TasksScreen } from '../screens/family/TasksScreen';
import { SettingsScreen } from '../screens/family/SettingsScreen';
import type { FamilyTabParamList } from './types';

const Tab = createBottomTabNavigator<FamilyTabParamList>();

type IoniconName = keyof typeof Ionicons.glyphMap;

interface TabIcons {
  active: IoniconName;
  inactive: IoniconName;
}

const FAMILY_TAB_ICONS: Record<keyof FamilyTabParamList, TabIcons> = {
  Dashboard: { active: 'map', inactive: 'map-outline' },
  Tasks: { active: 'list', inactive: 'list-outline' },
  Settings: { active: 'settings', inactive: 'settings-outline' },
};

const FAMILY_TAB_LABEL_KEYS: Record<keyof FamilyTabParamList, string> = {
  Dashboard: 'screens.dashboard',
  Tasks: 'screens.tasks',
  Settings: 'screens.settings',
};

export function FamilyNavigator(): JSX.Element {
  const { t } = useTranslation();
  // Fixed-height tab bars disable RN's automatic bottom inset — add it back.
  const insets = useSafeAreaInsets();

  const screenOptions = useMemo<BottomTabNavigationOptions>(
    () => ({
      headerShown: false,
      tabBarActiveTintColor: COLORS.primary,
      tabBarInactiveTintColor: COLORS.textSecondary,
      tabBarStyle: {
        height: SIZES.TAB_BAR_HEIGHT + insets.bottom,
        paddingBottom: Math.max(insets.bottom, SPACING.XS),
        backgroundColor: COLORS.white,
      },
      tabBarLabelStyle: {
        fontSize: FONTS.SM,
        fontWeight: '600',
      },
    }),
    [insets.bottom],
  );

  return (
    <Tab.Navigator screenOptions={screenOptions}>
      <Tab.Screen
        name="Dashboard"
        component={DashboardScreen}
        options={{
          tabBarLabel: t(FAMILY_TAB_LABEL_KEYS.Dashboard),
          tabBarIcon: ({ focused, color }) => (
            <Ionicons
              name={
                focused
                  ? FAMILY_TAB_ICONS.Dashboard.active
                  : FAMILY_TAB_ICONS.Dashboard.inactive
              }
              size={SIZES.TAB_ICON}
              color={color}
            />
          ),
        }}
      />
      <Tab.Screen
        name="Tasks"
        component={TasksScreen}
        options={{
          tabBarLabel: t(FAMILY_TAB_LABEL_KEYS.Tasks),
          tabBarIcon: ({ focused, color }) => (
            <Ionicons
              name={
                focused
                  ? FAMILY_TAB_ICONS.Tasks.active
                  : FAMILY_TAB_ICONS.Tasks.inactive
              }
              size={SIZES.TAB_ICON}
              color={color}
            />
          ),
        }}
      />
      <Tab.Screen
        name="Settings"
        component={SettingsScreen}
        options={{
          tabBarLabel: t(FAMILY_TAB_LABEL_KEYS.Settings),
          tabBarIcon: ({ focused, color }) => (
            <Ionicons
              name={
                focused
                  ? FAMILY_TAB_ICONS.Settings.active
                  : FAMILY_TAB_ICONS.Settings.inactive
              }
              size={SIZES.TAB_ICON}
              color={color}
            />
          ),
        }}
      />
    </Tab.Navigator>
  );
}
