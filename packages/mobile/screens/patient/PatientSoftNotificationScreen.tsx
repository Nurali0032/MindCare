import type { JSX } from 'react';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import Ionicons from '@expo/vector-icons/Ionicons';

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
              ? 'Thanks — your care circle knows you are okay.'
              : 'Help request sent to your care circle.',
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
              You're a bit far from home — everything okay?
            </Text>
            {response.isError && (
              <Text style={styles.error}>{response.error.message}</Text>
            )}
            <Pressable
              disabled={response.isPending}
              onPress={() => answer('OKAY')}
              style={[styles.button, styles.okButton]}
              accessibilityRole="button"
            >
              {response.isPending ? (
                <ActivityIndicator color={COLORS.white} />
              ) : (
                <Text style={styles.buttonLabel}>I'm okay</Text>
              )}
            </Pressable>
            <Pressable
              disabled={response.isPending}
              onPress={() => answer('NEED_HELP')}
              style={[styles.button, styles.helpButton]}
              accessibilityRole="button"
            >
              <Text style={styles.helpLabel}>I need help</Text>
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
