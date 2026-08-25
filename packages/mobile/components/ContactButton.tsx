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
  name: string;
  role: string;
  phone: string;
  photoUrl?: string;
}

export function ContactButton({
  name,
  role,
  phone,
  photoUrl,
}: ContactButtonProps): JSX.Element {
  const initials = useMemo(
    () =>
      name
        .split(' ')
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => word.charAt(0).toUpperCase())
        .join(''),
    [name],
  );

  const handlePress = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(
      () => undefined,
    );
    Linking.openURL(`tel:${phone}`).catch(() => undefined);
  }, [phone]);

  return (
    <Pressable
      onPress={handlePress}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
      accessibilityRole="button"
      accessibilityLabel={`${name}, ${role}`}
    >
      {photoUrl !== undefined ? (
        <Image source={{ uri: photoUrl }} style={styles.avatar} />
      ) : (
        <View style={styles.avatarPlaceholder}>
          <Text style={styles.initials}>{initials}</Text>
        </View>
      )}
      <Text style={styles.name} numberOfLines={1}>
        {name}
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
