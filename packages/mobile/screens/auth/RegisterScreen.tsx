import type { JSX } from 'react';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  COLORS,
  CONTENT_MAX_WIDTH,
  FONTS,
  MIN_NAME_LENGTH,
  PHONE_NATIONAL_LENGTH,
  RADIUS,
  SPACING,
  SIZES,
} from '../../constants';
import { LanguageSelector } from '../../components/LanguageSelector';
import { showToast } from '../../components/Toast';
import { useRegister } from '../../api/hooks/useAuth';
import i18n from '../../i18n';
import { formatNationalPhone, normalizePhone } from '../../utils/format';
import type { Language, UserRole } from '../../types';
import type { AuthStackParamList } from '../../navigation/types';

const ROLES: ReadonlyArray<UserRole> = ['PATIENT', 'FAMILY', 'DOCTOR'];

const ROLE_LABEL_KEYS: Record<UserRole, string> = {
  PATIENT: 'auth.role_patient',
  FAMILY: 'auth.role_family',
  DOCTOR: 'auth.role_doctor',
};

const PHONE_INPUT_MAX_LENGTH = 13;

type RegisterScreenProps = NativeStackScreenProps<
  AuthStackParamList,
  'Register'
>;

export function RegisterScreen({
  navigation,
}: RegisterScreenProps): JSX.Element {
  const { t, i18n } = useTranslation();
  const [name, setName] = useState('');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [role, setRole] = useState<UserRole>('PATIENT');

  const {
    mutate: mutateRegister,
    isPending: isRegistering,
  } = useRegister();

  const normalizedPhone = useMemo(
    () => normalizePhone(phoneDigits),
    [phoneDigits],
  );
  const formattedPhone = useMemo(
    () => formatNationalPhone(phoneDigits),
    [phoneDigits],
  );
  const canSubmit =
    name.trim().length >= MIN_NAME_LENGTH &&
    normalizedPhone !== null &&
    !isRegistering;

  const handlePhoneChange = useCallback((text: string) => {
    let digits = text.replace(/\D/g, '');
    if (digits.startsWith('8') && digits.length > 1) {
      digits = digits.slice(1);
    }
    setPhoneDigits(digits.slice(0, PHONE_NATIONAL_LENGTH));
  }, []);

  const handleSubmit = useCallback(() => {
    if (!canSubmit || normalizedPhone === null) {
      return;
    }
    mutateRegister(
      {
        name: name.trim(),
        phone: normalizedPhone,
        role,
        language: i18n.language as Language,
      },
      { onError: (error) => showToast(error.message) },
    );
  }, [canSubmit, normalizedPhone, name, role, i18n.language, mutateRegister]);

  const navigateToLogin = useCallback(() => {
    navigation.goBack();
  }, [navigation]);

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <ScrollView
        contentContainerStyle={styles.scroll}
        keyboardShouldPersistTaps="handled"
        bounces={false}
      >
        <LanguageSelector />
        <Text style={styles.title}>{t('auth.register_title')}</Text>

        <Text style={styles.label}>{t('auth.name')}</Text>
        <TextInput
          style={styles.input}
          value={name}
          onChangeText={setName}
          editable={!isRegistering}
          textContentType="name"
          autoComplete="name"
          accessibilityLabel={t('auth.name')}
        />

        <Text style={styles.label}>{t('auth.phone')}</Text>
        <View style={styles.phoneRow}>
          <View style={styles.phonePrefix}>
            <Text style={styles.phonePrefixText}>+7</Text>
          </View>
          <TextInput
            style={[styles.input, styles.phoneInput]}
            value={formattedPhone}
            onChangeText={handlePhoneChange}
            editable={!isRegistering}
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            autoComplete="tel"
            maxLength={PHONE_INPUT_MAX_LENGTH}
            placeholder="___ ___ __ __"
            placeholderTextColor={COLORS.textSecondary}
            accessibilityLabel={t('auth.phone')}
          />
        </View>

        <Text style={styles.label}>{t('auth.choose_role')}</Text>
        <View style={styles.roleRow}>
          {ROLES.map((item) => {
            const isActive = item === role;
            return (
              <Pressable
                key={item}
                onPress={() => setRole(item)}
                disabled={isRegistering}
                style={[styles.roleChip, isActive && styles.roleChipActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: isActive }}
                accessibilityLabel={t(ROLE_LABEL_KEYS[item])}
              >
                <Text
                  style={[
                    styles.roleLabel,
                    isActive && styles.roleLabelActive,
                  ]}
                  numberOfLines={1}
                >
                  {t(ROLE_LABEL_KEYS[item])}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Pressable
          onPress={handleSubmit}
          disabled={!canSubmit}
          style={({ pressed }) => [
            styles.primaryButton,
            !canSubmit && styles.disabledButton,
            pressed && styles.pressed,
          ]}
          accessibilityRole="button"
          accessibilityLabel={t('auth.register')}
        >
          {isRegistering ? (
            <ActivityIndicator size="small" color={COLORS.white} />
          ) : (
            <Text style={styles.primaryLabel}>{t('auth.register')}</Text>
          )}
        </Pressable>

        <Pressable
          onPress={navigateToLogin}
          style={styles.loginLink}
          hitSlop={SPACING.SM}
          disabled={isRegistering}
          accessibilityRole="button"
          accessibilityLabel={t('auth.login_title')}
        >
          <Text style={styles.link}>{t('auth.login_title')}</Text>
        </Pressable>
      </ScrollView>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  safeArea: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: SPACING.LG,
    alignSelf: 'center',
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
  },
  title: {
    fontSize: FONTS.XL,
    fontWeight: 'bold',
    color: COLORS.text,
    textAlign: 'center',
    marginVertical: SPACING.XL,
  },
  label: {
    fontSize: FONTS.MD,
    fontWeight: 'bold',
    color: COLORS.textSecondary,
    marginBottom: SPACING.SM,
    marginTop: SPACING.MD,
  },
  input: {
    height: SIZES.INPUT_HEIGHT,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.MD,
    paddingHorizontal: SPACING.LG,
    fontSize: FONTS.MD,
    color: COLORS.text,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.border,
  },
  phoneRow: {
    flexDirection: 'row',
  },
  phonePrefix: {
    width: SIZES.INPUT_HEIGHT / 2 + SIZES.INPUT_HEIGHT / 4,
    height: SIZES.INPUT_HEIGHT,
    backgroundColor: COLORS.white,
    borderTopLeftRadius: RADIUS.MD,
    borderBottomLeftRadius: RADIUS.MD,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.border,
    borderRightWidth: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  phonePrefixText: {
    fontSize: FONTS.MD,
    fontWeight: 'bold',
    color: COLORS.textSecondary,
  },
  phoneInput: {
    flex: 1,
    borderTopLeftRadius: 0,
    borderBottomLeftRadius: 0,
    letterSpacing: 2,
  },
  roleRow: {
    flexDirection: 'row',
    gap: SPACING.SM,
  },
  roleChip: {
    flex: 1,
    minHeight: SIZES.INPUT_HEIGHT / 2,
    borderRadius: RADIUS.FULL,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.textSecondary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.XS,
    backgroundColor: COLORS.white,
  },
  roleChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  roleLabel: {
    fontSize: FONTS.SM,
    fontWeight: '600',
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  roleLabelActive: {
    color: COLORS.white,
  },
  primaryButton: {
    marginTop: SPACING.XL,
    minHeight: SIZES.TOUCH_TARGET_MIN,
    borderRadius: RADIUS.MD,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  disabledButton: {
    opacity: 0.5,
  },
  pressed: {
    opacity: 0.85,
  },
  primaryLabel: {
    color: COLORS.white,
    fontSize: FONTS.BUTTON,
    fontWeight: 'bold',
  },
  loginLink: {
    alignSelf: 'center',
    marginTop: SPACING.LG,
    padding: SPACING.SM,
  },
  link: {
    fontSize: FONTS.MD,
    fontWeight: 'bold',
    color: COLORS.primary,
    textAlign: 'center',
  },
});
