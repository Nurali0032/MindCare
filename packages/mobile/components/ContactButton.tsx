import type { JSX } from 'react';
import { useCallback, useMemo } from 'react';
import {
  Image,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { COLORS, FONTS, RADIUS, SPACING, SIZES } from '../constants';

interface ContactButtonProps {
  name?: string | null;
  role: string;
  phone?: string | null;
  photoUrl?: string;
}

export function ContactButton({
  name,
  role,
  phone,
  photoUrl,
}: ContactButtonProps): JSX.Element {
  const displayName =
    typeof name === 'string' && name.trim().length > 0 ? name.trim() : role;
  const callablePhone =
    typeof phone === 'string' && phone.trim().length > 0
      ? phone.trim()
      : null;
  const initials = useMemo(
    () =>
      displayName
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => word.charAt(0).toUpperCase())
        .join(''),
    [displayName],
  );

  const handlePress = useCallback(() => {
    if (callablePhone === null) {
      return;
    }
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(
      () => undefined,
    );
    Linking.openURL(`tel:${callablePhone}`).catch(() => undefined);
  }, [callablePhone]);

  return (
    <Pressable
      onPress={handlePress}
      disabled={callablePhone === null}
      style={({ pressed }) => [
        styles.button,
        callablePhone === null && styles.disabled,
        pressed && styles.pressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={`${displayName}, ${role}`}
      accessibilityState={{ disabled: callablePhone === null }}
    >
      {photoUrl !== undefined ? (
        <Image source={{ uri: photoUrl }} style={styles.avatar} />
      ) : (
        <View style={styles.avatarPlaceholder}>
          <Text style={styles.initials}>{initials}</Text>
        </View>
      )}
      <Text style={styles.name} numberOfLines={1}>
        {displayName}
      </Text>
      <Text style={styles.role} numberOfLines={1}>
        {role}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flex: 1,
    minWidth: SIZES.CONTACT_BUTTON_MIN_WIDTH,
    minHeight: SIZES.CONTACT_BUTTON_MIN_HEIGHT,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.LG,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.background,
    padding: SPACING.MD,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    backgroundColor: COLORS.successBackground,
    opacity: 0.9,
  },
  disabled: {
    opacity: 0.55,
  },
  avatar: {
    width: SIZES.AVATAR,
    height: SIZES.AVATAR,
    borderRadius: RADIUS.FULL,
  },
  avatarPlaceholder: {
    width: SIZES.AVATAR,
    height: SIZES.AVATAR,
    borderRadius: RADIUS.FULL,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  initials: {
    color: COLORS.white,
    fontSize: FONTS.MD,
    fontWeight: 'bold',
  },
  name: {
    marginTop: SPACING.XS,
    fontSize: FONTS.MD,
    fontWeight: 'bold',
    color: COLORS.text,
    textAlign: 'center',
  },
  role: {
    marginTop: SPACING.XS,
    fontSize: FONTS.SM,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
});
