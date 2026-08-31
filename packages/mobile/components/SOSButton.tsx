import type { JSX } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { useTranslation } from 'react-i18next';
import {
  COLORS,
  DOCTOR_RELATION,
  FONTS,
  RADIUS,
  SPACING,
  SIZES,
} from '../constants';
import { useTriggerSos } from '../api/hooks/useActivity';
import { showToast } from './Toast';
const SOS_ALERT_SOUND = require('../assets/sos-alert.wav');
import type { FamilyMember } from '../types';

interface SOSButtonProps {
  contacts: FamilyMember[];
  patientId?: string | null;
}

export function SOSButton({
  contacts,
  patientId,
}: SOSButtonProps): JSX.Element {
  const { t } = useTranslation();
  const soundRef = useRef<AudioPlayer | null>(null);
  const [isCalling, setIsCalling] = useState(false);
  const triggerSos = useTriggerSos();

  useEffect(() => {
    void setAudioModeAsync({ playsInSilentMode: true }).catch(
      () => undefined,
    );
    const player = createAudioPlayer(SOS_ALERT_SOUND);
    player.volume = 1;
    soundRef.current = player;
    return () => {
      player.release();
      soundRef.current = null;
    };
  }, []);

  const placeCall = useCallback(async (): Promise<void> => {
    const familyContact =
      contacts.find(
        (contact) => contact.relation.toLowerCase() !== DOCTOR_RELATION,
      ) ?? contacts[0];
    if (familyContact === undefined) {
      Alert.alert(t('sos.confirm_title'), t('sos.no_contacts'));
      return;
    }
    setIsCalling(true);
    try {
      await Linking.openURL(`tel:${familyContact.phone}`);
    } finally {
      setIsCalling(false);
    }
  }, [contacts, t]);

  const requestConfirmation = useCallback(() => {
    Alert.alert(
      t('sos.confirm_title'),
      t('sos.confirm_message'),
      [
        { text: t('actions.cancel'), style: 'cancel' },
        {
          text: t('sos.confirm'),
          style: 'destructive',
          onPress: () => {
            void placeCall();
            if (patientId) {
              triggerSos.mutate(patientId, {
                onSuccess: () => showToast(t('sos.alert_sent')),
                onError: () => showToast(t('sos.alert_failed')),
              });
            }
          },
        },
      ],
      { cancelable: true },
    );
  }, [placeCall, patientId, t, triggerSos]);

  const handlePress = useCallback((): void => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy).catch(
      () => undefined,
    );
    const player = soundRef.current;
    if (player !== null) {
      void player.seekTo(0).catch(() => undefined);
      player.play();
    }
    requestConfirmation();
  }, [requestConfirmation]);

  return (
    <View pointerEvents="box-none" style={styles.wrapper}>
      <Pressable
        onPress={handlePress}
        disabled={isCalling}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={t('sos.button')}
      >
        {isCalling ? (
          <ActivityIndicator size="small" color={COLORS.white} />
        ) : (
          <Text style={styles.label}>{t('sos.button')}</Text>
        )}
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: 'absolute',
    left: SPACING.LG,
    right: SPACING.LG,
    bottom: SPACING.LG,
  },
  button: {
    height: SIZES.SOS_HEIGHT,
    borderRadius: RADIUS.LG,
    backgroundColor: COLORS.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.85,
  },
  label: {
    color: COLORS.white,
    fontSize: FONTS.BUTTON,
    fontWeight: 'bold',
  },
});
