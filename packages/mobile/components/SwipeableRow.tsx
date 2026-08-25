import type { JSX } from 'react';
import { useCallback, useEffect, useRef, type ReactNode } from 'react';
import {
  Animated,
  PanResponder,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  COLORS,
  FONTS,
  RADIUS,
  SPACING,
  SWIPE_ACTION_WIDTH,
  SWIPE_HORIZONTAL_ACTIVATION_DISTANCE,
  SWIPE_STAY_OPEN_MIN_DISTANCE,
  SWIPE_TRIGGER_DISTANCE,
} from '../constants';

export interface SwipeAction {
  label: string;
  backgroundColor: string;
  onTrigger: () => void;
}

interface SwipeableRowProps {
  children: ReactNode;
  startAction?: SwipeAction;
  endAction?: SwipeAction;
}

interface RowActions {
  start?: SwipeAction;
  end?: SwipeAction;
}

type OpenDirection = 'start' | 'end' | null;

export function SwipeableRow({
  children,
  startAction,
  endAction,
}: SwipeableRowProps): JSX.Element {
  const translateX = useRef(new Animated.Value(0)).current;
  const baseOffsetRef = useRef(0);
  const movingOffsetRef = useRef(0);
  const actionsRef = useRef<RowActions>({});

  useEffect(() => {
    actionsRef.current = { start: startAction, end: endAction };
  }, [startAction, endAction]);

  const settle = useCallback(
    (toValue: number) => {
      baseOffsetRef.current = toValue;
      movingOffsetRef.current = toValue;
      Animated.spring(translateX, {
        toValue,
        useNativeDriver: true,
      }).start();
    },
    [translateX],
  );

  const triggerAction = useCallback(
    (action: SwipeAction) => {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
        () => undefined,
      );
      settle(0);
      action.onTrigger();
    },
    [settle],
  );

  const panResponder = useRef(
    PanResponder.create({
      onMoveShouldSetPanResponder: (_event, gesture) =>
        Math.abs(gesture.dx) > SWIPE_HORIZONTAL_ACTIVATION_DISTANCE &&
        Math.abs(gesture.dx) > Math.abs(gesture.dy) * 2 &&
        (actionsRef.current.start !== undefined ||
          actionsRef.current.end !== undefined),
      onPanResponderGrant: () => {
        translateX.stopAnimation((value) => {
          baseOffsetRef.current = value;
          movingOffsetRef.current = value;
        });
      },
      onPanResponderMove: (_event, gesture) => {
        let next = baseOffsetRef.current + gesture.dx;
        if (next > SWIPE_ACTION_WIDTH) {
          next = SWIPE_ACTION_WIDTH;
        }
        if (next < -SWIPE_ACTION_WIDTH) {
          next = -SWIPE_ACTION_WIDTH;
        }
        if (
          (next > 0 && actionsRef.current.start === undefined) ||
          (next < 0 && actionsRef.current.end === undefined)
        ) {
          next = 0;
        }
        movingOffsetRef.current = next;
        translateX.setValue(next);
      },
      onPanResponderRelease: () => {
        const offset = movingOffsetRef.current;
        const direction: OpenDirection =
          offset > 0 ? 'start' : offset < 0 ? 'end' : null;
        if (direction !== null && Math.abs(offset) >= SWIPE_TRIGGER_DISTANCE) {
          const action =
            direction === 'start'
              ? actionsRef.current.start
              : actionsRef.current.end;
          if (action !== undefined) {
            triggerAction(action);
            return;
          }
        }
        if (
          direction !== null &&
          Math.abs(offset) >= SWIPE_STAY_OPEN_MIN_DISTANCE
        ) {
          settle(direction === 'start' ? SWIPE_ACTION_WIDTH : -SWIPE_ACTION_WIDTH);
          return;
        }
        settle(0);
      },
      onPanResponderTerminate: () => {
        settle(0);
      },
    }),
  ).current;

  return (
    <View style={styles.container} {...panResponder.panHandlers}>
      {startAction !== undefined && (
        <View
          style={[
            styles.actionBackground,
            styles.startBackground,
            { backgroundColor: startAction.backgroundColor },
          ]}
        >
          <Text style={styles.actionLabel}>{startAction.label}</Text>
        </View>
      )}
      {endAction !== undefined && (
        <View
          style={[
            styles.actionBackground,
            styles.endBackground,
            { backgroundColor: endAction.backgroundColor },
          ]}
        >
          <Text style={styles.actionLabel}>{endAction.label}</Text>
        </View>
      )}
      <Animated.View
        style={[styles.content, { transform: [{ translateX }] }]}
      >
        {children}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    borderRadius: RADIUS.LG,
    marginBottom: SPACING.SM,
  },
  actionBackground: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },
  startBackground: {
    alignItems: 'flex-start',
    paddingLeft: SPACING.LG,
  },
  endBackground: {
    alignItems: 'flex-end',
    paddingRight: SPACING.LG,
  },
  actionLabel: {
    color: COLORS.white,
    fontSize: FONTS.MD,
    fontWeight: 'bold',
  },
  content: {
    backgroundColor: COLORS.background,
  },
});
