import type { JSX } from 'react';
import { useCallback } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import { COLORS, RADIUS, SIZES, SPACING } from '../constants';

const SHADOW_OPACITY = 0.3;
const SHADOW_RADIUS = 4;
const SHADOW_HEIGHT = 2;
const FAB_ICON_NAME = 'add';

interface FabButtonProps {
  onPress: () => void;
  accessibilityLabel: string;
}

export function FabButton({
  onPress,
  accessibilityLabel,
}: FabButtonProps): JSX.Element {
  const handlePress = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(
      () => undefined,
    );
    onPress();
  }, [onPress]);

  return (
    <Pressable
      onPress={handlePress}
      style={({ pressed }) => [styles.fab, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
    >
      <Ionicons
        name={FAB_ICON_NAME}
        size={SIZES.TAB_ICON_LARGE}
        color={COLORS.white}
      />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: SPACING.LG,
    bottom: SPACING.XL,
    width: SIZES.FAB_SIZE,
    height: SIZES.FAB_SIZE,
    borderRadius: RADIUS.FULL,
    backgroundColor: COLORS.cta,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: COLORS.text,
    shadowOpacity: SHADOW_OPACITY,
    shadowRadius: SHADOW_RADIUS,
    shadowOffset: { width: 0, height: SHADOW_HEIGHT },
    elevation: SHADOW_HEIGHT,
  },
  pressed: {
    opacity: 0.85,
  },
});
