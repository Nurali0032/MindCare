import type { JSX } from 'react';
import { useEffect, useRef, useState } from 'react';
import { Animated, StyleSheet, Text, View } from 'react-native';
import {
  COLORS,
  FONTS,
  RADIUS,
  SPACING,
  SIZES,
  TOAST_ANIM_MS,
  TOAST_VISIBLE_MS,
} from '../constants';

type ToastListener = (message: string) => void;

let toastListener: ToastListener | null = null;

export function showToast(message: string): void {
  toastListener?.(message);
}

interface ToastState {
  message: string;
  id: number;
}

interface ToastHostProps {
  visibleMs?: number;
}

export function ToastHost({
  visibleMs = TOAST_VISIBLE_MS,
}: ToastHostProps): JSX.Element {
  const [state, setState] = useState<ToastState | null>(null);
  const opacity = useRef(new Animated.Value(0)).current;
  const counterRef = useRef(0);
  const animationRef = useRef<Animated.CompositeAnimation | null>(null);

  useEffect(() => {
    const listener: ToastListener = (message) => {
      counterRef.current += 1;
      setState({ message, id: counterRef.current });
    };
    toastListener = listener;
    return () => {
      toastListener = null;
      animationRef.current?.stop();
      animationRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (state === null) {
      return undefined;
    }
    opacity.setValue(0);
    const animation = Animated.sequence([
      Animated.timing(opacity, {
        toValue: 1,
        duration: TOAST_ANIM_MS,
        useNativeDriver: true,
      }),
      Animated.delay(visibleMs),
      Animated.timing(opacity, {
        toValue: 0,
        duration: TOAST_ANIM_MS,
        useNativeDriver: true,
      }),
    ]);
    animationRef.current = animation;
    animation.start(({ finished }) => {
      if (finished) {
        setState(null);
      }
    });
    return () => {
      animation.stop();
    };
  }, [state, opacity, visibleMs]);

  return (
    <View pointerEvents="none" style={styles.container}>
      {state !== null && (
        <Animated.View style={[styles.toast, { opacity }]}>
          <Text style={styles.message}>{state.message}</Text>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: 'absolute',
    top: SIZES.TOAST_TOP_OFFSET,
    left: SPACING.LG,
    right: SPACING.LG,
    alignItems: 'center',
  },
  toast: {
    backgroundColor: COLORS.text,
    borderRadius: RADIUS.MD,
    paddingHorizontal: SPACING.MD,
    paddingVertical: SPACING.SM,
    maxWidth: '90%',
  },
  message: {
    color: COLORS.white,
    fontSize: FONTS.MD,
  },
});
