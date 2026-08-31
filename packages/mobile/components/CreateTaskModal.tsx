import type { JSX } from 'react';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import DateTimePicker, {
  type DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import {
  COLORS,
  FONTS,
  RADIUS,
  SPACING,
  SIZES,
  TASK_CATEGORY_EMOJI,
  TASK_TITLE_MAX_LENGTH,
} from '../constants';
import { showToast } from './Toast';
import { useCreateTask } from '../api/hooks/useTasks';
import { formatDateShort, formatTime } from '../utils/format';
import type { RepeatType, TaskCategory } from '../types';

const CATEGORIES: ReadonlyArray<TaskCategory> = [
  'PILL',
  'WALK',
  'MEAL',
  'OTHER',
];

const REPEAT_OPTIONS: ReadonlyArray<RepeatType> = ['NONE', 'DAILY', 'WEEKLY'];

const DEFAULT_HOUR_OFFSET = 1;

type PickerMode = 'date' | 'time' | null;

interface CreateTaskModalProps {
  visible: boolean;
  patientId: string;
  onClose: () => void;
}

function defaultScheduledAt(): Date {
  const date = new Date();
  date.setHours(date.getHours() + DEFAULT_HOUR_OFFSET, 0, 0, 0);
  return date;
}

function applyDatePart(dateSource: Date, timeSource: Date): Date {
  return new Date(
    dateSource.getFullYear(),
    dateSource.getMonth(),
    dateSource.getDate(),
    timeSource.getHours(),
    timeSource.getMinutes(),
  );
}

function applyTimePart(timeSource: Date, dateSource: Date): Date {
  return new Date(
    dateSource.getFullYear(),
    dateSource.getMonth(),
    dateSource.getDate(),
    timeSource.getHours(),
    timeSource.getMinutes(),
  );
}

export function CreateTaskModal({
  visible,
  patientId,
  onClose,
}: CreateTaskModalProps): JSX.Element | null {
  const { t } = useTranslation();
  const {
    mutate: mutateCreate,
    isPending: isSaving,
  } = useCreateTask();
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<TaskCategory>('OTHER');
  const [scheduledAt, setScheduledAt] = useState<Date>(defaultScheduledAt);
  const [repeatType, setRepeatType] = useState<RepeatType>('NONE');
  const [pickerMode, setPickerMode] = useState<PickerMode>(null);

  useEffect(() => {
    if (visible) {
      setTitle('');
      setCategory('OTHER');
      setScheduledAt(defaultScheduledAt());
      setRepeatType('NONE');
      setPickerMode(null);
    }
  }, [visible]);

  const canSave = title.trim().length > 0 && !isSaving;

  const handleSave = useCallback(() => {
    if (title.trim().length === 0) {
      showToast(t('create.error_required'));
      return;
    }
    mutateCreate(
      {
        patientId,
        title: title.trim(),
        category,
        repeatType,
        scheduledAt: scheduledAt.toISOString(),
      },
      {
        onSuccess: () => {
          showToast(t('create.saved'));
          onClose();
        },
        onError: (error) => showToast(error.message),
      },
    );
  }, [t, title, mutateCreate, patientId, category, repeatType, scheduledAt, onClose]);

  const handlePickerChange = useCallback(
    (event: DateTimePickerEvent, selectedDate?: Date) => {
      setPickerMode(null);
      if (event.type === 'set' && selectedDate !== undefined) {
        setScheduledAt((prev) =>
          pickerMode === 'date'
            ? applyDatePart(selectedDate, prev)
            : applyTimePart(selectedDate, prev),
        );
      }
    },
    [pickerMode],
  );

  const openDatePicker = useCallback(() => setPickerMode('date'), []);
  const openTimePicker = useCallback(() => setPickerMode('time'), []);

  if (!visible) {
    return null;
  }

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <KeyboardAvoidingView
        style={styles.overlay}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={styles.sheet}>
          <ScrollView
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.headerRow}>
              <Text style={styles.title}>{t('create.title')}</Text>
              <Pressable
                onPress={onClose}
                hitSlop={SPACING.SM}
                accessibilityRole="button"
                accessibilityLabel={t('common.close')}
              >
                <Ionicons name="close" size={FONTS.XL} color={COLORS.textSecondary} />
              </Pressable>
            </View>

            <Text style={styles.label}>{t('tasks.add_title')}</Text>
            <TextInput
              style={styles.input}
              value={title}
              onChangeText={setTitle}
              editable={!isSaving}
              maxLength={TASK_TITLE_MAX_LENGTH}
              placeholderTextColor={COLORS.textSecondary}
              accessibilityLabel={t('tasks.add_title')}
            />

            <Text style={styles.label}>{t('create.category')}</Text>
            <View style={styles.chipRow}>
              {CATEGORIES.map((item) => {
                const isActive = item === category;
                return (
                  <Pressable
                    key={item}
                    onPress={() => setCategory(item)}
                    disabled={isSaving}
                    style={[styles.categoryChip, isActive && styles.chipActive]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isActive }}
                    accessibilityLabel={t(`categories.${item.toLowerCase()}`)}
                  >
                    <Text style={styles.categoryEmoji}>
                      {TASK_CATEGORY_EMOJI[item]}
                    </Text>
                    <Text
                      style={[
                        styles.chipLabel,
                        isActive && styles.chipLabelActive,
                      ]}
                      numberOfLines={1}
                    >
                      {t(`categories.${item.toLowerCase()}`)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.dateTimeRow}>
              <View style={styles.dateTimeColumn}>
                <Text style={styles.label}>{t('create.date')}</Text>
                <Pressable
                  onPress={openDatePicker}
                  disabled={isSaving}
                  style={styles.fieldButton}
                  accessibilityRole="button"
                  accessibilityLabel={t('create.date')}
                >
                  <Text style={styles.fieldValue}>
                    {formatDateShort(scheduledAt.toISOString())}
                  </Text>
                </Pressable>
              </View>
              <View style={styles.dateTimeColumn}>
                <Text style={styles.label}>{t('create.time')}</Text>
                <Pressable
                  onPress={openTimePicker}
                  disabled={isSaving}
                  style={styles.fieldButton}
                  accessibilityRole="button"
                  accessibilityLabel={t('create.time')}
                >
                  <Text style={styles.fieldValue}>
                    {formatTime(scheduledAt.toISOString())}
                  </Text>
                </Pressable>
              </View>
            </View>

            <Text style={styles.label}>{t('repeat.title')}</Text>
            <View style={styles.chipRow}>
              {REPEAT_OPTIONS.map((option) => {
                const isActive = option === repeatType;
                return (
                  <Pressable
                    key={option}
                    onPress={() => setRepeatType(option)}
                    disabled={isSaving}
                    style={[styles.repeatChip, isActive && styles.chipActive]}
                    accessibilityRole="button"
                    accessibilityState={{ selected: isActive }}
                    accessibilityLabel={t(`repeat.${option.toLowerCase()}`)}
                  >
                    <Text
                      style={[
                        styles.chipLabel,
                        isActive && styles.chipLabelActive,
                      ]}
                      numberOfLines={1}
                    >
                      {t(`repeat.${option.toLowerCase()}`)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.buttonRow}>
              <Pressable
                onPress={onClose}
                disabled={isSaving}
                style={({ pressed }) => [
                  styles.button,
                  styles.cancelButton,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={t('actions.cancel')}
              >
                <Text style={styles.cancelLabel}>{t('actions.cancel')}</Text>
              </Pressable>
              <Pressable
                onPress={handleSave}
                disabled={!canSave}
                style={({ pressed }) => [
                  styles.button,
                  styles.saveButton,
                  !canSave && styles.disabledButton,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
                accessibilityLabel={t('actions.save')}
              >
                {isSaving ? (
                  <ActivityIndicator size="small" color={COLORS.white} />
                ) : (
                  <Text style={styles.saveLabel}>{t('actions.save')}</Text>
                )}
              </Pressable>
            </View>
          </ScrollView>

          {pickerMode !== null && (
            <DateTimePicker
              value={scheduledAt}
              mode={pickerMode}
              is24Hour
              display="default"
              onChange={handlePickerChange}
            />
          )}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(38, 70, 83, 0.5)',
    justifyContent: 'flex-end',
  },
  sheet: {
    backgroundColor: COLORS.background,
    borderTopLeftRadius: RADIUS.XL,
    borderTopRightRadius: RADIUS.XL,
    maxHeight: '90%',
  },
  scrollContent: {
    padding: SPACING.LG,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: SPACING.MD,
  },
  title: {
    fontSize: FONTS.XL,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  label: {
    fontSize: FONTS.MD,
    fontWeight: 'bold',
    color: COLORS.textSecondary,
    marginTop: SPACING.MD,
    marginBottom: SPACING.SM,
  },
  input: {
    height: SIZES.INPUT_HEIGHT / 2 + SIZES.INPUT_HEIGHT / 4,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.MD,
    paddingHorizontal: SPACING.LG,
    fontSize: FONTS.MD,
    color: COLORS.text,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.background,
  },
  chipRow: {
    flexDirection: 'row',
    gap: SPACING.SM,
  },
  categoryChip: {
    flex: 1,
    minHeight: SIZES.INPUT_HEIGHT / 2 + SIZES.TOUCH_TARGET_MIN / 6,
    borderRadius: RADIUS.MD,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.textSecondary,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.XS,
    gap: SPACING.XS,
  },
  categoryEmoji: {
    fontSize: FONTS.BUTTON,
  },
  repeatChip: {
    flex: 1,
    minHeight: SIZES.INPUT_HEIGHT / 2,
    borderRadius: RADIUS.FULL,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.textSecondary,
    backgroundColor: COLORS.white,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: SPACING.XS,
  },
  chipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  chipLabel: {
    fontSize: FONTS.SM,
    fontWeight: '600',
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  chipLabelActive: {
    color: COLORS.white,
  },
  dateTimeRow: {
    flexDirection: 'row',
    gap: SPACING.SM,
  },
  dateTimeColumn: {
    flex: 1,
  },
  fieldButton: {
    height: SIZES.INPUT_HEIGHT / 2 + SIZES.INPUT_HEIGHT / 4,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.MD,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.background,
    alignItems: 'flex-start',
    justifyContent: 'center',
    paddingHorizontal: SPACING.LG,
  },
  fieldValue: {
    fontSize: FONTS.MD,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  buttonRow: {
    flexDirection: 'row',
    gap: SPACING.SM,
    marginTop: SPACING.XL,
  },
  button: {
    flex: 1,
    minHeight: SIZES.TOUCH_TARGET_MIN,
    borderRadius: RADIUS.MD,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelButton: {
    backgroundColor: COLORS.white,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.textSecondary,
  },
  saveButton: {
    backgroundColor: COLORS.primary,
  },
  disabledButton: {
    opacity: 0.5,
  },
  pressed: {
    opacity: 0.85,
  },
  cancelLabel: {
    color: COLORS.textSecondary,
    fontSize: FONTS.MD,
    fontWeight: 'bold',
  },
  saveLabel: {
    color: COLORS.white,
    fontSize: FONTS.MD,
    fontWeight: 'bold',
  },
});
