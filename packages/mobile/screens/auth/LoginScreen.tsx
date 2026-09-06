import type { JSX } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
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
  OTP_LENGTH,
  PHONE_NATIONAL_LENGTH,
  RADIUS,
  SPACING,
  SIZES,
} from '../../constants';
import { moderateScale } from '../../utils/responsive';
import { LanguageSelector } from '../../components/LanguageSelector';
import { showToast } from '../../components/Toast';
import { useLogin, useSendOtp } from '../../api/hooks/useAuth';
import { formatNationalPhone, normalizePhone } from '../../utils/format';
import type { AuthStackParamList } from '../../navigation/types';

const OTP_BOX_SIZE = moderateScale(56);
const OTP_BOX_BORDER_WIDTH = 2;
const PHONE_INPUT_MAX_LENGTH = 13;

interface OtpInputProps {
  value: string;
  onChange: (value: string) => void;
  editable: boolean;
}

function OtpInput({
  value,
  onChange,
  editable,
}: OtpInputProps): JSX.Element {
  const inputRefs = useRef<Array<TextInput | null>>([]);
  const [focusedIndex, setFocusedIndex] = useState(-1);

  const handleChange = useCallback(
    (index: number, text: string) => {
      const digit = text.replace(/\D/g, '').charAt(0);
      const chars = value.split('');
      while (chars.length <= index) {
        chars.push('');
      }
      chars[index] = digit;
      onChange(chars.join('').slice(0, OTP_LENGTH));
      if (digit !== '' && index < OTP_LENGTH - 1) {
        inputRefs.current[index + 1]?.focus();
      }
    },
    [onChange, value],
  );

  const handleKeyPress = useCallback(
    (index: number, key: string) => {
      if (key !== 'Backspace') {
        return;
      }
      if (value.charAt(index) === '' && index > 0) {
        inputRefs.current[index - 1]?.focus();
      }
    },
    [value],
  );

  return (
    <View style={styles.otpRow}>
      {Array.from({ length: OTP_LENGTH }, (_, index) => (
        <TextInput
          key={index}
          ref={(element) => {
            inputRefs.current[index] = element;
          }}
          style={[
            styles.otpBox,
            focusedIndex === index && styles.otpBoxFocused,
          ]}
          value={value.charAt(index)}
          onChangeText={(text) => handleChange(index, text)}
          onFocus={() => setFocusedIndex(index)}
          onBlur={() => setFocusedIndex(-1)}
          onKeyPress={(event) => handleKeyPress(index, event.nativeEvent.key)}
          editable={editable}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          maxLength={1}
        />
      ))}
    </View>
  );
}

type LoginScreenProps = NativeStackScreenProps<AuthStackParamList, 'Login'>;

export function LoginScreen({ navigation }: LoginScreenProps): JSX.Element {
  const { t } = useTranslation();
  const [phoneDigits, setPhoneDigits] = useState('');
  const [otp, setOtp] = useState('');
  const [step, setStep] = useState<'phone' | 'otp'>('phone');
  const submittedOtpRef = useRef('');

  const sendOtpMutation = useSendOtp();
  const {
    mutate: mutateLogin,
    isPending: isLoggingIn,
    error: loginError,
    reset: resetLogin,
  } = useLogin();

  const normalizedPhone = useMemo(
    () => normalizePhone(phoneDigits),
    [phoneDigits],
  );
  const formattedPhone = useMemo(
    () => formatNationalPhone(phoneDigits),
    [phoneDigits],
  );
  const isOtpComplete = useMemo(
    () => otp.replace(/\D/g, '').length === OTP_LENGTH,
    [otp],
  );
  const canSubmitPhone = normalizedPhone !== null;
  const isSendingCode = sendOtpMutation.isPending;

  const handlePhoneChange = useCallback((text: string) => {
    resetLogin();
    let digits = text.replace(/\D/g, '');
    if (digits.startsWith('8') && digits.length > 1) {
      digits = digits.slice(1);
    }
    setPhoneDigits(digits.slice(0, PHONE_NATIONAL_LENGTH));
  }, [resetLogin]);

  const handleOtpChange = useCallback(
    (value: string) => {
      resetLogin();
      setOtp(value);
    },
    [resetLogin],
  );

  const handleSendCode = useCallback(() => {
    if (!canSubmitPhone || normalizedPhone === null || isSendingCode) {
      return;
    }
    sendOtpMutation.mutate(normalizedPhone, {
      onSuccess: () => {
        setStep('otp');
        setOtp('');
        submittedOtpRef.current = '';
      },
      onError: (error) => showToast(error.message),
    });
  }, [canSubmitPhone, normalizedPhone, isSendingCode, sendOtpMutation]);

  const submitLogin = useCallback(() => {
    if (!canSubmitPhone || normalizedPhone === null) {
      return;
    }
    if (!isOtpComplete || isLoggingIn) {
      return;
    }
    mutateLogin(
      { phone: normalizedPhone, otp },
      { onError: (error) => showToast(error.message) },
    );
  }, [
    canSubmitPhone,
    normalizedPhone,
    isOtpComplete,
    isLoggingIn,
    mutateLogin,
    otp,
  ]);

  useEffect(() => {
    if (
      normalizedPhone !== null &&
      isOtpComplete &&
      submittedOtpRef.current !== otp &&
      !isLoggingIn
    ) {
      submittedOtpRef.current = otp;
      mutateLogin(
        { phone: normalizedPhone, otp },
        {
          // Never reset submittedOtpRef here: resetting it makes this
          // effect re-fire and resubmit the same failing code in a loop,
          // which instantly burns through the API rate limit.
          onError: (error) => showToast(error.message),
        },
      );
    }
  }, [
    otp,
    normalizedPhone,
    isOtpComplete,
    isLoggingIn,
    mutateLogin,
  ]);

  const handleEditPhone = useCallback(() => {
    resetLogin();
    setStep('phone');
    setOtp('');
    submittedOtpRef.current = '';
  }, [resetLogin]);

  const navigateToRegister = useCallback(() => {
    navigation.navigate('Register');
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
        <Text style={styles.brand}>{t('app_name')}</Text>
        <Text style={styles.title}>{t('auth.login_title')}</Text>

        <Text style={styles.label}>{t('auth.phone')}</Text>
        <View style={styles.phoneRow}>
          <View style={[styles.phonePrefix, step === 'otp' && styles.inputDisabled]}>
            <Text style={styles.phonePrefixText}>+7</Text>
          </View>
          <TextInput
            style={[
              styles.input,
              styles.phoneInput,
              step === 'otp' && styles.inputDisabled,
            ]}
            value={formattedPhone}
            onChangeText={handlePhoneChange}
            editable={step === 'phone'}
            keyboardType="phone-pad"
            textContentType="telephoneNumber"
            autoComplete="tel"
            maxLength={PHONE_INPUT_MAX_LENGTH}
            placeholder="___ ___ __ __"
            placeholderTextColor={COLORS.textSecondary}
            accessibilityLabel={t('auth.phone')}
          />
        </View>

        {step === 'phone' ? (
          <Pressable
            onPress={handleSendCode}
            disabled={!canSubmitPhone || isSendingCode}
            style={({ pressed }) => [
              styles.primaryButton,
              (!canSubmitPhone || isSendingCode) && styles.disabledButton,
              pressed && styles.pressed,
            ]}
            accessibilityRole="button"
            accessibilityLabel={t('auth.send_code')}
          >
            {isSendingCode ? (
              <ActivityIndicator size="small" color={COLORS.white} />
            ) : (
              <Text style={styles.primaryLabel}>{t('auth.send_code')}</Text>
            )}
          </Pressable>
        ) : (
          <>
            <Text style={styles.label}>{t('auth.otp')}</Text>
            <OtpInput
              value={otp}
              onChange={handleOtpChange}
              editable={!isLoggingIn}
            />
            {loginError !== null && (
              <Text
                style={styles.errorText}
                accessibilityRole="alert"
                accessibilityLiveRegion="polite"
              >
                {loginError.message}
              </Text>
            )}
            <Pressable
              onPress={submitLogin}
              disabled={!isOtpComplete || isLoggingIn}
              style={({ pressed }) => [
                styles.primaryButton,
                (!isOtpComplete || isLoggingIn) && styles.disabledButton,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel={t('auth.enter')}
            >
              {isLoggingIn ? (
                <ActivityIndicator size="small" color={COLORS.white} />
              ) : (
                <Text style={styles.primaryLabel}>{t('auth.enter')}</Text>
              )}
            </Pressable>
            <View style={styles.linkRow}>
              <Pressable
                onPress={handleEditPhone}
                hitSlop={SPACING.SM}
                disabled={isLoggingIn}
              >
                <Text style={styles.link}>{t('auth.edit_phone')}</Text>
              </Pressable>
              <Pressable
                onPress={handleSendCode}
                hitSlop={SPACING.SM}
                disabled={isSendingCode}
              >
                <Text style={styles.link}>{t('auth.resend_code')}</Text>
              </Pressable>
            </View>
          </>
        )}

        <Pressable
          onPress={navigateToRegister}
          style={styles.registerLink}
          hitSlop={SPACING.SM}
          accessibilityRole="button"
          accessibilityLabel={t('auth.register_title')}
        >
          <Text style={styles.link}>{t('auth.register_title')}</Text>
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
  brand: {
    fontSize: FONTS.XXL,
    fontWeight: 'bold',
    color: COLORS.primary,
    textAlign: 'center',
    marginTop: SPACING.XL,
    marginBottom: SPACING.XS,
  },
  title: {
    fontSize: FONTS.XL,
    fontWeight: 'bold',
    color: COLORS.text,
    textAlign: 'center',
    marginBottom: SPACING.XL,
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
    fontSize: FONTS.LG,
    color: COLORS.text,
    letterSpacing: 1,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.border,
  },
  inputDisabled: {
    backgroundColor: COLORS.background,
    color: COLORS.textSecondary,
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
    fontSize: FONTS.LG,
    fontWeight: 'bold',
    color: COLORS.textSecondary,
  },
  phoneInput: {
    flex: 1,
    borderTopLeftRadius: 0,
    borderBottomLeftRadius: 0,
    letterSpacing: 2,
  },
  primaryButton: {
    marginTop: SPACING.LG,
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
  otpRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: SPACING.SM,
  },
  otpBox: {
    width: OTP_BOX_SIZE,
    height: SIZES.INPUT_HEIGHT,
    borderRadius: RADIUS.MD,
    backgroundColor: COLORS.white,
    textAlign: 'center',
    fontSize: FONTS.XL,
    fontWeight: 'bold',
    color: COLORS.text,
    borderWidth: OTP_BOX_BORDER_WIDTH,
    borderColor: COLORS.border,
  },
  otpBoxFocused: {
    borderColor: COLORS.primary,
  },
  errorText: {
    color: COLORS.danger,
    fontSize: FONTS.SM,
    marginTop: SPACING.SM,
    textAlign: 'center',
  },
  linkRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: SPACING.LG,
  },
  registerLink: {
    alignSelf: 'center',
    marginTop: SPACING.XXL,
    padding: SPACING.SM,
  },
  link: {
    fontSize: FONTS.MD,
    fontWeight: 'bold',
    color: COLORS.primary,
    textAlign: 'center',
  },
});
