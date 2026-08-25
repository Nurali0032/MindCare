import type { JSX } from 'react';
import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { Marker } from 'react-native-maps';
import {
  COLORS,
  MARKER_DOT_SIZE,
  MARKER_RING_SIZE,
  PULSE_DURATION_MS,
  RADIUS,
} from '../constants';

const DOT_BORDER_WIDTH = 2;
const SCALE_MAX = 2.4;

interface PatientLocationMarkerProps {
  latitude: number;
  longitude: number;
}

export function PatientLocationMarker({
  latitude,
  longitude,
}: PatientLocationMarkerProps): JSX.Element {
  const pulse = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const animation = Animated.loop(
      Animated.timing(pulse, {
        toValue: 1,
        duration: PULSE_DURATION_MS,
        useNativeDriver: true,
      }),
    );
    animation.start();
    return () => {
      animation.stop();
    };
  }, [pulse]);

  return (
    <Marker coordinate={{ latitude, longitude }} anchor={{ x: 0.5, y: 0.5 }}>
      <View style={styles.wrap}>
        <Animated.View
          style={[
            styles.ring,
            {
              opacity: pulse.interpolate({
                inputRange: [0, 1],
                outputRange: [0.5, 0],
              }),
              transform: [
                {
                  scale: pulse.interpolate({
                    inputRange: [0, 1],
                    outputRange: [1, SCALE_MAX],
                  }),
                },
              ],
            },
          ]}
        />
        <View style={styles.dot} />
      </View>
    </Marker>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: MARKER_RING_SIZE,
    height: MARKER_RING_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    width: MARKER_RING_SIZE,
    height: MARKER_RING_SIZE,
    borderRadius: RADIUS.FULL,
    backgroundColor: COLORS.accent,
  },
  dot: {
    width: MARKER_DOT_SIZE,
    height: MARKER_DOT_SIZE,
    borderRadius: RADIUS.FULL,
    backgroundColor: COLORS.accent,
    borderWidth: DOT_BORDER_WIDTH,
    borderColor: COLORS.white,
  },
});
