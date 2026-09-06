import type { JSX } from 'react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  COLORS,
  CONTENT_MAX_WIDTH,
  FONTS,
  RADIUS,
  SPACING,
  SIZES,
} from '../../constants';
import { useAuthStore } from '../../store/useAuthStore';
import {
  useDeleteTask,
  useMarkTaskDone,
  useTasks,
} from '../../api/hooks/useTasks';
import { usePatients } from '../../api/hooks/usePatients';
import { CreateTaskModal } from '../../components/CreateTaskModal';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { FabButton } from '../../components/FAB';
import { showToast } from '../../components/Toast';
import { SwipeableRow } from '../../components/SwipeableRow';
import { isSameDay } from '../../utils/format';
import { TaskCard } from '../../components/TaskCard';
import type { Patient, Task } from '../../types';
import type { FamilyTabParamList } from '../../navigation/types';

type TasksScreenProps = BottomTabScreenProps<FamilyTabParamList, 'Tasks'>;

type TaskFilter = 'all' | 'today' | 'done' | 'missed';

interface FilterTab {
  key: TaskFilter;
  labelKey: string;
}

const FILTER_TABS: ReadonlyArray<FilterTab> = [
  { key: 'all', labelKey: 'tasks.filter_all' },
  { key: 'today', labelKey: 'tasks.filter_today' },
  { key: 'done', labelKey: 'tasks.filter_done' },
  { key: 'missed', labelKey: 'tasks.filter_missed' },
];

function startOfToday(): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function matchesFilter(task: Task, filter: TaskFilter): boolean {
  const scheduled = new Date(task.scheduledAt);
  switch (filter) {
    case 'today':
      return isSameDay(scheduled, new Date());
    case 'done':
      return task.isDone;
    case 'missed':
      return !task.isDone && scheduled.getTime() < startOfToday().getTime();
    case 'all':
    default:
      return true;
  }
}

export function TasksScreen(_props: TasksScreenProps): JSX.Element {
  const { t } = useTranslation();
  const user = useAuthStore((state) => state.user);

  const linkedPatientIds = useMemo(
    () => {
      const ids = Array.isArray(user?.linkedPatientIds)
        ? user.linkedPatientIds
        : typeof user?.linkedPatientId === 'string'
          ? [user.linkedPatientId]
          : [];
      return ids.filter((id) => typeof id === 'string' && id.length > 0);
    },
    [user],
  );

  const [selectedPatientId, setSelectedPatientId] = useState<string | undefined>(
    () => user?.linkedPatientId ?? user?.linkedPatientIds?.[0],
  );
  const [activeFilter, setActiveFilter] = useState<TaskFilter>('all');
  const [isSelectorVisible, setIsSelectorVisible] = useState(false);
  const [isTaskModalVisible, setIsTaskModalVisible] = useState(false);

  const patientsQuery = usePatients(linkedPatientIds);
  const tasksQuery = useTasks(selectedPatientId);
  const { mutate: mutateMarkDone } = useMarkTaskDone();
  const { mutate: mutateDeleteTask } = useDeleteTask();

  useEffect(() => {
    if (
      (selectedPatientId === undefined ||
        !linkedPatientIds.includes(selectedPatientId)) &&
      linkedPatientIds.length > 0
    ) {
      setSelectedPatientId(linkedPatientIds[0]);
    }
  }, [linkedPatientIds, selectedPatientId]);

  const filteredTasks = useMemo(() => {
    const tasks = tasksQuery.data ?? [];
    return tasks
      .filter((task) => matchesFilter(task, activeFilter))
      .sort(
        (a, b) =>
          new Date(a.scheduledAt).getTime() -
          new Date(b.scheduledAt).getTime(),
      );
  }, [tasksQuery.data, activeFilter]);

  const selectedPatientName = useMemo(
    () =>
      patientsQuery.data?.find((patient) => patient.id === selectedPatientId)
        ?.name ?? t('common.loading'),
    [patientsQuery.data, selectedPatientId, t],
  );

  const handleDone = useCallback(
    (taskId: string) => {
      if (selectedPatientId === undefined || selectedPatientId.length === 0) {
        return;
      }
      mutateMarkDone(
        { patientId: selectedPatientId, taskId },
        { onError: (error) => showToast(error.message) },
      );
    },
    [selectedPatientId, mutateMarkDone],
  );

  const handleDelete = useCallback(
    (taskId: string) => {
      if (selectedPatientId === undefined || selectedPatientId.length === 0) {
        return;
      }
      mutateDeleteTask(
        { patientId: selectedPatientId, taskId },
        { onError: (error) => showToast(error.message) },
      );
    },
    [selectedPatientId, mutateDeleteTask],
  );

  const handleRefresh = useCallback(() => {
    void tasksQuery.refetch();
  }, [tasksQuery]);

  const openTaskModal = useCallback(() => setIsTaskModalVisible(true), []);
  const closeTaskModal = useCallback(() => setIsTaskModalVisible(false), []);
  const openSelector = useCallback(() => setIsSelectorVisible(true), []);
  const closeSelector = useCallback(() => setIsSelectorVisible(false), []);

  const selectPatient = useCallback(
    (patientId: string) => {
      setSelectedPatientId(patientId);
      closeSelector();
    },
    [closeSelector],
  );

  const eventKeyExtractor = useCallback((item: Task) => item.id, []);

  const renderTask = useCallback(
    ({ item }: { item: Task }) => (
      <SwipeableRow
        startAction={
          item.isDone
            ? undefined
            : {
                label: t('actions.done'),
                backgroundColor: COLORS.accent,
                onTrigger: () => handleDone(item.id),
              }
        }
        endAction={{
          label: t('tasks.delete'),
          backgroundColor: COLORS.danger,
          onTrigger: () => handleDelete(item.id),
        }}
      >
        <TaskCardWrapper task={item} onDone={handleDone} />
      </SwipeableRow>
    ),
    [t, handleDone, handleDelete],
  );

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
          onPress={handleRefresh}
          style={styles.retryButton}
          accessibilityRole="button"
          accessibilityLabel={t('common.retry')}
        >
          <Text style={styles.retryLabel}>{t('common.retry')}</Text>
        </Pressable>
      </View>
    );
  } else if (filteredTasks.length === 0) {
    content = (
      <View style={styles.stateContainer}>
        <Text style={styles.emptyText}>{t('tasks.empty')}</Text>
      </View>
    );
  } else {
    content = (
      <FlatList
        style={styles.list}
        contentContainerStyle={styles.listContent}
        data={filteredTasks}
        keyExtractor={eventKeyExtractor}
        renderItem={renderTask}
        refreshControl={
          <RefreshControl
            refreshing={tasksQuery.isRefetching}
            onRefresh={handleRefresh}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
          />
        }
      />
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.headerBlock}>
        <View style={styles.headerRow}>
          <Text style={styles.header}>{t('tasks.title')}</Text>
          {linkedPatientIds.length > 1 && (
            <Pressable
              onPress={openSelector}
              style={styles.patientChip}
              accessibilityRole="button"
              accessibilityLabel={t('patients.select')}
            >
              <Text style={styles.patientChipLabel} numberOfLines={1}>
                {selectedPatientName}
              </Text>
              <Ionicons
                name="chevron-down"
                size={FONTS.MD + SIZES.ACTIVITY_DOT / 2}
                color={COLORS.primary}
              />
            </Pressable>
          )}
        </View>

        <View style={styles.tabsRow}>
          {FILTER_TABS.map((tab) => {
            const isActive = tab.key === activeFilter;
            return (
              <Pressable
                key={tab.key}
                onPress={() => setActiveFilter(tab.key)}
                style={[styles.tabChip, isActive && styles.tabChipActive]}
                accessibilityRole="button"
                accessibilityState={{ selected: isActive }}
                accessibilityLabel={t(tab.labelKey)}
              >
                <Text
                  style={[
                    styles.tabLabel,
                    isActive && styles.tabLabelActive,
                  ]}
                  numberOfLines={1}
                >
                  {t(tab.labelKey)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <ErrorBoundary>{content}</ErrorBoundary>

      {patientsQuery.data !== undefined && (
        <Modal
          visible={isSelectorVisible}
          transparent
          animationType="fade"
          onRequestClose={closeSelector}
        >
          <Pressable style={styles.selectorOverlay} onPress={closeSelector}>
            <View style={styles.selectorCard}>
              <Text style={styles.selectorTitle}>{t('patients.select')}</Text>
              {patientsQuery.data.map((patient: Patient) => (
                <Pressable
                  key={patient.id}
                  onPress={() => selectPatient(patient.id)}
                  style={({ pressed }) => [
                    styles.selectorRow,
                    pressed && styles.selectorRowPressed,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={patient.name}
                >
                  <Text style={styles.selectorName} numberOfLines={1}>
                    {patient.name}
                  </Text>
                  {patient.id === selectedPatientId && (
                    <Ionicons
                      name="checkmark"
                      size={FONTS.LG}
                      color={COLORS.primary}
                    />
                  )}
                </Pressable>
              ))}
            </View>
          </Pressable>
        </Modal>
      )}

      {selectedPatientId !== undefined && selectedPatientId.length > 0 && (
        <>
          <FabButton
            onPress={openTaskModal}
            accessibilityLabel={t('actions.add')}
          />
          <CreateTaskModal
            visible={isTaskModalVisible}
            patientId={selectedPatientId}
            onClose={closeTaskModal}
          />
        </>
      )}
    </SafeAreaView>
  );
}

interface TaskCardWrapperProps {
  task: Task;
  onDone: (taskId: string) => void;
}

function TaskCardWrapper({
  task,
  onDone,
}: TaskCardWrapperProps): JSX.Element {
  return (
    <View style={styles.cardWrapper}>
      <TaskCard task={task} onDone={() => onDone(task.id)} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  headerBlock: {
    paddingHorizontal: SPACING.LG,
    paddingTop: SPACING.XL,
    paddingBottom: SPACING.SM,
    alignSelf: 'center',
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.SM,
    marginBottom: SPACING.MD,
  },
  header: {
    flex: 1,
    fontSize: FONTS.XL,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  patientChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.XS,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.FULL,
    paddingHorizontal: SPACING.MD,
    paddingVertical: SPACING.XS,
    maxWidth: '50%',
  },
  patientChipLabel: {
    flexShrink: 1,
    fontSize: FONTS.SM,
    fontWeight: 'bold',
    color: COLORS.primary,
  },
  tabsRow: {
    flexDirection: 'row',
    gap: SPACING.SM,
  },
  tabChip: {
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
  tabChipActive: {
    backgroundColor: COLORS.primary,
    borderColor: COLORS.primary,
  },
  tabLabel: {
    fontSize: FONTS.SM,
    fontWeight: '600',
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  tabLabelActive: {
    color: COLORS.white,
  },
  list: {
    flex: 1,
  },
  listContent: {
    padding: SPACING.LG,
    paddingTop: SPACING.SM,
    paddingBottom: SIZES.FAB_SIZE + SPACING.XL * 2,
    alignSelf: 'center',
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
  },
  cardWrapper: {
    backgroundColor: COLORS.background,
  },
  selectorOverlay: {
    flex: 1,
    backgroundColor: 'rgba(38, 70, 83, 0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.XL,
  },
  selectorCard: {
    width: '100%',
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.LG,
    padding: SPACING.LG,
  },
  selectorTitle: {
    fontSize: FONTS.LG,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: SPACING.MD,
  },
  selectorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: SPACING.SM,
    minHeight: SIZES.TOUCH_TARGET_MIN / 2 + SIZES.TOUCH_TARGET_MIN / 4,
    paddingHorizontal: SPACING.SM,
    borderRadius: RADIUS.SM,
  },
  selectorRowPressed: {
    backgroundColor: COLORS.successBackground,
  },
  selectorName: {
    flex: 1,
    fontSize: FONTS.MD,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  stateContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: SPACING.XL,
  },
  stateText: {
    marginTop: SPACING.MD,
    fontSize: FONTS.MD,
    color: COLORS.textSecondary,
  },
  emptyText: {
    fontSize: FONTS.MD,
    color: COLORS.textSecondary,
    textAlign: 'center',
  },
  errorText: {
    fontSize: FONTS.MD,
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
    fontSize: FONTS.MD,
    fontWeight: 'bold',
  },
});
