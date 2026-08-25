import type { JSX } from 'react';
import { useMemo } from 'react';
import {
  createBottomTabNavigator,
  type BottomTabNavigationOptions,
} from '@react-navigation/bottom-tabs';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import { COLORS, FONTS, SPACING, SIZES } from '../constants';
import { HomeScreen } from '../screens/patient/HomeScreen';
import { ContactsScreen } from '../screens/patient/ContactsScreen';
import type { PatientTabParamList } from './types';

const Tab = createBottomTabNavigator<PatientTabParamList>();

type IoniconName = keyof typeof Ionicons.glyphMap;

interface TabIcons {
  active: IoniconName;
  inactive: IoniconName;
}

const PATIENT_TAB_ICONS: Record<keyof PatientTabParamList, TabIcons> = {
  Home: { active: 'checkmark-circle', inactive: 'checkmark-circle-outline' },
  Contacts: { active: 'call', inactive: 'call-outline' },
};

export function PatientNavigator(): JSX.Element {
  const { t } = useTranslation();

  const screenOptions = useMemo<BottomTabNavigationOptions>(
    () => ({
      headerShown: false,
      tabBarActiveTintColor: COLORS.primary,
      tabBarInactiveTintColor: COLORS.textSecondary,
      tabBarStyle: {
        height: SIZES.TAB_BAR_HEIGHT_LARGE,
        paddingTop: SPACING.SM,
        backgroundColor: COLORS.white,
      },
      tabBarLabelStyle: {
        fontSize: FONTS.LG,
        fontWeight: '600',
      },
      tabBarItemStyle: {
        paddingVertical: SPACING.XS,
      },
    }),
    [],
  );

  return (
    <Tab.Navigator screenOptions={screenOptions}>
      <Tab.Screen
        name="Home"
        component={HomeScreen}
        options={{
          tabBarLabel: t('screens.dashboard'),
          tabBarIcon: ({ focused, color }) => (
            <Ionicons
              name={
                focused
                  ? PATIENT_TAB_ICONS.Home.active
                  : PATIENT_TAB_ICONS.Home.inactive
              }
              size={SIZES.TAB_ICON_LARGE}
              color={color}
            />
          ),
        }}
      />
      <Tab.Screen
        name="Contacts"
        component={ContactsScreen}
        options={{
          tabBarLabel: t('contacts.title'),
          tabBarIcon: ({ focused, color }) => (
            <Ionicons
              name={
                focused
                  ? PATIENT_TAB_ICONS.Contacts.active
                  : PATIENT_TAB_ICONS.Contacts.inactive
              }
              size={SIZES.TAB_ICON_LARGE}
              color={color}
            />
          ),
        }}
      />
    </Tab.Navigator>
  );
}
