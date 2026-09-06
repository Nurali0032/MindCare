import type { JSX } from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AccessibilityInfo,
  ActivityIndicator,
  Alert,
  Animated,
  AppState,
  Easing,
  Linking,
  type LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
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
  onLayout?: (event: LayoutChangeEvent) => void;
}

const SOS_HOLD_MS = 3000;

export function SOSButton({
  contacts,
  patientId,
  onLayout,
}: SOSButtonProps): JSX.Element {
  const { t } = useTranslation();
  const soundRef = useRef<AudioPlayer | null>(null);
  const [isCalling, setIsCalling] = useState(false);
  const triggerSos = useTriggerSos();
  const progress = useRef(new Animated.Value(0)).current;
  const holdingRef = useRef(false);
  const [isHolding, setIsHolding] = useState(false);
  const [screenReaderEnabled, setScreenReaderEnabled] = useState(false);
  const disabled = isCalling || triggerSos.isPending;

  const cancelHold = useCallback(() => {
    holdingRef.current = false;
    progress.stopAnimation();
    progress.setValue(0);
    setIsHolding(false);
  }, [progress]);

  useFocusEffect(useCallback(() => cancelHold, [cancelHold]));

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active') cancelHold();
    });
    return () => subscription.remove();
  }, [cancelHold]);

  useEffect(() => {
    let cancelled = false;
    let changed = false;
    const subscription = AccessibilityInfo.addEventListener(
      'screenReaderChanged',
      (enabled) => {
        changed = true;
        cancelHold();
        setScreenReaderEnabled(enabled);
      },
    );
    void AccessibilityInfo.isScreenReaderEnabled()
      .then((enabled) => {
        if (!cancelled && !changed) setScreenReaderEnabled(enabled);
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
      subscription.remove();
    };
  }, [cancelHold]);

  useEffect(() => {
    if (disabled) cancelHold();
  }, [cancelHold, disabled]);

  const startHold = (): void => {
    if (disabled || screenReaderEnabled || holdingRef.current) return;
    holdingRef.current = true;
    setIsHolding(true);
    progress.setValue(0);
    // Animation is feedback only. Pressable owns the hold timer and cancels
    // it when the finger leaves the target or the responder is interrupted.
    Animated.timing(progress, {
      toValue: 1,
      duration: SOS_HOLD_MS,
      easing: Easing.linear,
      useNativeDriver: false,
    }).start();
  };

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

  const completeHold = (): void => {
    if (!holdingRef.current || disabled || screenReaderEnabled) return;
    cancelHold();
    handlePress();
  };

  const openAccessibleConfirmation = (): void => {
    if (disabled) return;
    cancelHold();
    requestConfirmation();
  };

  return (
    <View pointerEvents="box-none" style={styles.wrapper} onLayout={onLayout}>
      <Pressable
        testID="sos-hold-button"
        onPressIn={startHold}
        onPressOut={cancelHold}
        onLongPress={completeHold}
        delayLongPress={SOS_HOLD_MS}
        onPress={screenReaderEnabled ? openAccessibleConfirmation : undefined}
        disabled={disabled}
        style={({ pressed }) => [styles.button, pressed && styles.pressed]}
        accessibilityRole="button"
        accessibilityLabel={t('sos.button')}
        accessibilityHint={t(
          screenReaderEnabled ? 'sos.confirm_hint' : 'sos.hold_hint',
        )}
        accessibilityState={{ disabled, busy: disabled }}
      >
        {disabled ? (
          <ActivityIndicator size="small" color={COLORS.white} />
        ) : (
          <>
            <Text style={styles.label}>{t('sos.button')}</Text>
            <Text style={styles.hint}>
              {t(
                screenReaderEnabled
                  ? 'sos.confirm_hint'
                  : isHolding
                    ? 'sos.keep_holding'
                    : 'sos.hold_to_confirm',
              )}
            </Text>
          </>
        )}
        <View pointerEvents="none" accessible={false} style={styles.progressTrack}>
          <Animated.View
            testID="sos-hold-progress"
            style={[
              styles.progressFill,
              {
                width: progress.interpolate({
                  inputRange: [0, 1],
                  outputRange: ['0%', '100%'],
                }),
              },
            ]}
          />
        </View>
      </Pressable>
      <Pressable
        onPress={openAccessibleConfirmation}
        disabled={disabled}
        accessibilityRole="button"
        accessibilityHint={t('sos.confirm_hint')}
        accessibilityState={{ disabled }}
        style={styles.alternative}
      >
        <Text style={styles.alternativeLabel}>{t('sos.cannot_hold')}</Text>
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
    minHeight: SIZES.SOS_HEIGHT,
    paddingHorizontal: SPACING.MD,
    paddingVertical: SPACING.MD,
    borderRadius: RADIUS.LG,
    backgroundColor: COLORS.danger,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  hint: {
    color: COLORS.white,
    fontSize: FONTS.SM,
    textAlign: 'center',
    marginTop: 4,
  },
  progressTrack: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.25)',
  },
  progressFill: { height: '100%', backgroundColor: COLORS.white },
  alternative: {
    minHeight: SIZES.TOUCH_TARGET_MIN,
    padding: SPACING.SM,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.background,
    borderRadius: RADIUS.MD,
  },
  alternativeLabel: {
    color: COLORS.text,
    fontSize: FONTS.SM,
    textAlign: 'center',
    textDecorationLine: 'underline',
  },
  pressed: {
    opacity: 0.85,
  },
  label: {
    color: COLORS.white,
    fontSize: FONTS.BUTTON,
    fontWeight: 'bold',
    textAlign: 'center',
  },
});
