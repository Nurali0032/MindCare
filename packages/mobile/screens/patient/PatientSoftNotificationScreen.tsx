import type { JSX } from 'react';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';

import { useRespondToSoftNotification } from '../../api/hooks/useSafeZone';
import {
  COLORS,
  CONTENT_MAX_WIDTH,
  FONTS,
  RADIUS,
  SPACING,
  SIZES,
} from '../../constants';
import type { RootStackParamList } from '../../navigation/types';

type Props = NativeStackScreenProps<RootStackParamList, 'PatientSoftCheck'>;

export function PatientSoftNotificationScreen({
  route,
  navigation,
}: Props): JSX.Element {
  const { t } = useTranslation();
  const response = useRespondToSoftNotification();
  const [confirmation, setConfirmation] = useState<string | null>(null);

  useEffect(() => {
    if (!confirmation) return undefined;
    const timer = setTimeout(() => navigation.goBack(), 1400);
    return () => clearTimeout(timer);
  }, [confirmation, navigation]);

  const answer = (value: 'OKAY' | 'NEED_HELP'): void => {
    response.mutate(
      { patientId: route.params.patientId, response: value },
      {
        onSuccess: () =>
          setConfirmation(
            value === 'OKAY'
              ? t('soft_check.okay_confirmation')
              : t('soft_check.help_confirmation'),
          ),
      },
    );
  };

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.card}>
        {confirmation ? (
          <>
            <Ionicons name="checkmark-circle" size={72} color={COLORS.accent} />
            <Text style={styles.confirmation}>{confirmation}</Text>
          </>
        ) : (
          <>
            <Ionicons name="home-outline" size={64} color={COLORS.primary} />
            <Text style={styles.message}>
              {t('soft_check.question')}
            </Text>
            {response.isError && (
              <Text style={styles.error}>{t('errors.server_error')}</Text>
            )}
            <Pressable
              disabled={response.isPending}
              onPress={() => answer('OKAY')}
              style={[styles.button, styles.okButton]}
              accessibilityRole="button"
              accessibilityLabel={t('soft_check.okay')}
            >
              {response.isPending ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <Text style={styles.buttonLabel}>{t('soft_check.okay')}</Text>
              )}
            </Pressable>
            <Pressable
              disabled={response.isPending}
              onPress={() => answer('NEED_HELP')}
              style={[styles.button, styles.helpButton]}
              accessibilityRole="button"
              accessibilityLabel={t('soft_check.need_help')}
            >
              <Text style={styles.helpLabel}>{t('soft_check.need_help')}</Text>
            </Pressable>
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.primarySoft,
    justifyContent: 'center',
    padding: SPACING.LG,
  },
  card: {
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
    alignSelf: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.XL,
    padding: SPACING.XL,
  },
  message: {
    marginVertical: SPACING.XL,
    color: COLORS.text,
    fontSize: FONTS.XL,
    fontWeight: 'bold',
    lineHeight: 36,
    textAlign: 'center',
  },
  confirmation: {
    marginTop: SPACING.LG,
    color: COLORS.text,
    fontSize: FONTS.LG,
    fontWeight: 'bold',
    textAlign: 'center',
  },
  error: {
    color: COLORS.danger,
    fontSize: FONTS.MD,
    textAlign: 'center',
    marginBottom: SPACING.MD,
  },
  button: {
    width: '100%',
    minHeight: SIZES.TOUCH_TARGET_MIN + 12,
    borderRadius: RADIUS.LG,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: SPACING.MD,
  },
  okButton: { backgroundColor: COLORS.primary },
  helpButton: {
    backgroundColor: COLORS.white,
    borderWidth: 2,
    borderColor: COLORS.danger,
  },
  buttonLabel: {
    color: COLORS.white,
    fontSize: FONTS.BUTTON,
    fontWeight: 'bold',
  },
  helpLabel: {
    color: COLORS.danger,
    fontSize: FONTS.BUTTON,
    fontWeight: 'bold',
  },
});
