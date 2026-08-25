import type { JSX } from 'react';
import {
  useCallback,
  useMemo,
  memo,
} from 'react';
import {
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import {
  COLORS,
  FONTS,
  RADIUS,
  SPACING,
  SIZES,
  TASK_CATEGORY_EMOJI,
} from '../constants';
import { formatTime } from '../utils/format';
import type { Task } from '../types';

const CHECKBOX_BORDER_WIDTH = 2;
const ACTIVE_OPACITY = 0.75;

interface TaskCardProps {
  task: Task;
  onPress?: () => void;
  onDone?: () => void;
}

function TaskCardBase({
  task,
  onPress,
  onDone,
}: TaskCardProps): JSX.Element {
  const { t } = useTranslation();
  const scheduledTime = useMemo(
    () => formatTime(task.scheduledAt),
    [task.scheduledAt],
  );

  const handlePress = useCallback(() => {
    onPress?.();
  }, [onPress]);

  const handleDone = useCallback(() => {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(
      () => undefined,
    );
    onDone?.();
  }, [onDone]);

  return (
    <TouchableOpacity
      onPress={handlePress}
      disabled={onPress === undefined}
      activeOpacity={ACTIVE_OPACITY}
      style={[
        styles.card,
        {
          backgroundColor: task.isDone
            ? COLORS.successBackground
            : COLORS.white,
        },
      ]}
      accessibilityRole="button"
      accessibilityState={{ checked: task.isDone }}
      accessibilityLabel={`${task.title}, ${scheduledTime}`}
    >
      <Text style={styles.emoji}>{TASK_CATEGORY_EMOJI[task.category]}</Text>
      <View style={styles.center}>
        <Text
          style={[styles.title, task.isDone && styles.titleDone]}
          numberOfLines={1}
        >
          {task.title}
        </Text>
        <Text style={styles.time}>{scheduledTime}</Text>
      </View>
      <Pressable
        onPress={handleDone}
        disabled={onDone === undefined || task.isDone}
        hitSlop={SPACING.MD}
        style={[
          styles.checkbox,
          {
            borderColor: task.isDone ? COLORS.accent : COLORS.textSecondary,
            backgroundColor: task.isDone ? COLORS.accent : 'transparent',
          },
        ]}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: task.isDone }}
        accessibilityLabel={t('tasks.mark_done')}
      >
        {task.isDone ? (
          <Ionicons
            name="checkmark"
            size={SIZES.CHECKMARK_ICON}
            color={COLORS.white}
          />
        ) : null}
      </Pressable>
    </TouchableOpacity>
  );
}

export const TaskCard = memo(TaskCardBase);

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: SIZES.TOUCH_TARGET_MIN,
    borderRadius: RADIUS.LG,
    padding: SPACING.MD,
    marginBottom: SPACING.SM,
  },
  emoji: {
    fontSize: FONTS.XL,
    marginRight: SPACING.MD,
  },
  center: {
    flex: 1,
    marginRight: SPACING.SM,
  },
  title: {
    fontSize: FONTS.MD,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  titleDone: {
    textDecorationLine: 'line-through',
    color: COLORS.textSecondary,
  },
  time: {
    fontSize: FONTS.SM,
    color: COLORS.textSecondary,
    marginTop: SPACING.XS,
  },
  checkbox: {
    width: SIZES.CHECKBOX,
    height: SIZES.CHECKBOX,
    borderRadius: RADIUS.FULL,
    borderWidth: CHECKBOX_BORDER_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
