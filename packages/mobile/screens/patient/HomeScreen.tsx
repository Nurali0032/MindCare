import type { JSX } from 'react';
import { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useTranslation } from 'react-i18next';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  COLORS,
  CONTENT_MAX_WIDTH,
  FONTS,
  GREETING_AFTERNOON_START_HOUR,
  GREETING_EVENING_START_HOUR,
  GREETING_MORNING_START_HOUR,
  MAX_VISIBLE_TODAY_TASKS,
  RADIUS,
  SPACING,
  SIZES,
} from '../../constants';
import { useAuthStore } from '../../store/useAuthStore';
import { useMarkTaskDone, useTasks } from '../../api/hooks/useTasks';
import { useFamilyMembers } from '../../api/hooks/useFamily';
import { useTaskReminderScheduler } from '../../hooks/useTaskReminderScheduler';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { SOSButton } from '../../components/SOSButton';
import { TaskCard } from '../../components/TaskCard';
import { showToast } from '../../components/Toast';
import { isSameDay } from '../../utils/format';
import type { PatientTabParamList } from '../../navigation/types';
import { navigationRef } from '../../navigation/navigationRef';

const CONTENT_BOTTOM_PADDING = SIZES.SOS_HEIGHT + SPACING.XXL;
const EMPTY_EMOJI = '🙂';

type HomeScreenProps = BottomTabScreenProps<PatientTabParamList, 'Home'>;

export function HomeScreen(_props: HomeScreenProps): JSX.Element {
  const { t } = useTranslation();
  const [sosHeight, setSosHeight] = useState(CONTENT_BOTTOM_PADDING);
  // Data endpoints require the patient profile id, not the user id.
  const patientId = useAuthStore((state) => state.user?.linkedPatientId ?? null);
  const userName = useAuthStore((state) => state.user?.name ?? '');

  const tasksQuery = useTasks(patientId ?? undefined);
  const { mutate: mutateMarkDone } = useMarkTaskDone();
  const { data: familyMembers = [] } = useFamilyMembers(patientId ?? undefined);

  useTaskReminderScheduler(tasksQuery.data);

  const greetingKey = useMemo<
    'greeting_morning' | 'greeting_afternoon' | 'greeting_evening'
  >(() => {
    const hour = new Date().getHours();
    if (hour >= GREETING_MORNING_START_HOUR && hour < GREETING_AFTERNOON_START_HOUR) {
      return 'greeting_morning';
    }
    if (hour >= GREETING_AFTERNOON_START_HOUR && hour < GREETING_EVENING_START_HOUR) {
      return 'greeting_afternoon';
    }
    return 'greeting_evening';
  }, []);

  const todayLabel = useMemo(() => {
    const now = new Date();
    const months = t('date.months', { returnObjects: true }) as string[];
    const weekdays = t('date.weekdays', { returnObjects: true }) as string[];
    return t('date.today', {
      weekday: weekdays[now.getDay()],
      day: now.getDate(),
      month: months[now.getMonth()],
    });
  }, [t]);

  const todaysTasks = useMemo(() => {
    const tasks = tasksQuery.data ?? [];
    const now = new Date();
    return tasks
      .filter((task) => isSameDay(new Date(task.scheduledAt), now))
      .sort(
        (a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime(),
      );
  }, [tasksQuery.data]);

  const visibleTasks = useMemo(
    () => todaysTasks.slice(0, MAX_VISIBLE_TODAY_TASKS),
    [todaysTasks],
  );
  const remainingCount = todaysTasks.length - visibleTasks.length;

  const handleDone = useCallback(
    (taskId: string) => {
      if (patientId === null) {
        return;
      }
      mutateMarkDone(
        { patientId, taskId },
        { onError: (error) => showToast(error.message) },
      );
    },
    [patientId, mutateMarkDone],
  );

  const handleRetry = useCallback(() => {
    void tasksQuery.refetch();
  }, [tasksQuery]);

  let content: JSX.Element;

  if (tasksQuery.isLoading) {
    content = (
      <View style={styles.stateContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.stateText}>{t('common.loading')}</Text>
      </View>
    );
  } else if (tasksQuery.isError) {
    content = (
      <View style={styles.stateContainer}>
        <Text style={styles.errorText}>{t('errors.server_error')}</Text>
        <Pressable
          onPress={handleRetry}
          style={styles.retryButton}
          accessibilityRole="button"
          accessibilityLabel={t('common.retry')}
        >
          <Text style={styles.retryLabel}>{t('common.retry')}</Text>
        </Pressable>
      </View>
    );
  } else if (visibleTasks.length === 0) {
    content = (
      <View style={styles.stateContainer}>
        <Text style={styles.emptyEmoji}>{EMPTY_EMOJI}</Text>
        <Text style={styles.emptyText}>{t('tasks.empty')}</Text>
      </View>
    );
  } else {
    content = (
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: sosHeight + SPACING.XXL },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.greeting}>{t(greetingKey, { name: userName })}</Text>
        <Text style={styles.date}>{todayLabel}</Text>

        {visibleTasks.map((task) => (
          <TaskCard key={task.id} task={task} onDone={() => handleDone(task.id)} />
        ))}

        {remainingCount > 0 && (
          <Text style={styles.remaining}>
            {t('tasks.more', { remaining: remainingCount })}
          </Text>
        )}
      </ScrollView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      {patientId && (
        <View style={styles.safeZoneActionRow}>
          <Pressable
            onPress={() => navigationRef.navigate('SafeZoneSetup', { patientId })}
            style={styles.safeZoneButton}
          >
            <Text style={styles.safeZoneButtonLabel}>{t('safezone.set')}</Text>
          </Pressable>
        </View>
      )}
      <ErrorBoundary>{content}</ErrorBoundary>
      <SOSButton
        contacts={familyMembers}
        patientId={patientId}
        onLayout={(event) => setSosHeight(event.nativeEvent.layout.height)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  safeZoneActionRow: {
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
    alignSelf: 'center',
    alignItems: 'flex-end',
    paddingHorizontal: SPACING.LG,
    paddingTop: SPACING.SM,
  },
  safeZoneButton: {
    minHeight: 44,
    borderRadius: RADIUS.FULL,
    backgroundColor: COLORS.primarySoft,
    paddingHorizontal: SPACING.LG,
    alignItems: 'center',
    justifyContent: 'center',
  },
  safeZoneButtonLabel: {
    color: COLORS.primary,
    fontSize: FONTS.MD,
    fontWeight: 'bold',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: SPACING.LG,
    paddingBottom: CONTENT_BOTTOM_PADDING,
    alignSelf: 'center',
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
  },
  stateContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.XL,
  },
  stateText: {
    marginTop: SPACING.MD,
    fontSize: FONTS.LG,
    color: COLORS.textSecondary,
  },
  errorText: {
    fontSize: FONTS.LG,
    fontWeight: 'bold',
    color: COLORS.danger,
    textAlign: 'center',
    marginBottom: SPACING.LG,
  },
  retryButton: {
    minHeight: SIZES.TOUCH_TARGET_MIN,
    paddingHorizontal: SPACING.XL,
    borderRadius: RADIUS.MD,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  retryLabel: {
    color: COLORS.white,
    fontSize: FONTS.LG,
    fontWeight: 'bold',
  },
  emptyEmoji: {
    fontSize: FONTS.XXL,
  },
  emptyText: {
    marginTop: SPACING.MD,
    fontSize: FONTS.LG,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  greeting: {
    fontSize: FONTS.XXL,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: SPACING.XS,
  },
  date: {
    fontSize: FONTS.LG,
    color: COLORS.textSecondary,
    marginBottom: SPACING.LG,
  },
  remaining: {
    marginTop: SPACING.SM,
    fontSize: FONTS.LG,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
});
