import type { JSX } from 'react';
import { memo, useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { COLORS, FONTS, RADIUS, SPACING, SIZES } from '../constants';
import { formatRelativeTime, formatTime } from '../utils/format';
import type { ActivityEvent, ActivityEventType } from '../types';

const TYPE_COLORS: Record<ActivityEventType, string> = {
  TASK_CREATED: COLORS.info,
  TASK_DONE: COLORS.accent,
  TASK_MISSED: COLORS.danger,
  LOCATION_CHANGED: COLORS.info,
  SOS_TRIGGERED: COLORS.danger,
  REMINDER_SENT: COLORS.cta,
  ZONE_EXIT: COLORS.cta,
  ZONE_EXIT_ESCALATED: COLORS.danger,
  DEVICE_OFFLINE: COLORS.info,
  ACKNOWLEDGED_BY_PATIENT: COLORS.accent,
};

const TYPE_LABEL_KEYS: Record<ActivityEventType, string> = {
  TASK_CREATED: 'activity.events.task_created',
  TASK_DONE: 'activity.events.task_done',
  TASK_MISSED: 'activity.events.task_missed',
  LOCATION_CHANGED: 'activity.events.location_changed',
  SOS_TRIGGERED: 'activity.events.sos_triggered',
  REMINDER_SENT: 'activity.events.reminder_sent',
  ZONE_EXIT: 'activity.events.zone_exit',
  ZONE_EXIT_ESCALATED: 'activity.events.zone_exit_escalated',
  DEVICE_OFFLINE: 'activity.events.device_offline',
  ACKNOWLEDGED_BY_PATIENT: 'activity.events.acknowledged_by_patient',
};

interface ActivityFeedItemProps {
  event: ActivityEvent;
  isLast?: boolean;
}

function ActivityFeedItemBase({
  event,
  isLast = false,
}: ActivityFeedItemProps): JSX.Element {
  const { t } = useTranslation();
  const relativeTime = useMemo(
    () => formatRelativeTime(event.createdAt, t),
    [event.createdAt, t],
  );
  const exactTime = useMemo(() => formatTime(event.createdAt), [event.createdAt]);

  return (
    <View style={[styles.row, !isLast && styles.separator]}>
      <View style={[styles.dot, { backgroundColor: TYPE_COLORS[event.type] }]} />
      <View style={styles.center}>
        <Text style={styles.description}>{t(TYPE_LABEL_KEYS[event.type])}</Text>
        <Text style={styles.relative}>{relativeTime}</Text>
      </View>
      <Text style={styles.exact}>{exactTime}</Text>
    </View>
  );
}

export const ActivityFeedItem = memo(ActivityFeedItemBase);

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: SPACING.MD,
  },
  separator: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: COLORS.background,
  },
  dot: {
    width: SIZES.ACTIVITY_DOT,
    height: SIZES.ACTIVITY_DOT,
    borderRadius: RADIUS.FULL,
    marginRight: SPACING.MD,
  },
  center: {
    flex: 1,
  },
  description: {
    fontSize: FONTS.MD,
    color: COLORS.text,
  },
  relative: {
    fontSize: FONTS.SM,
    color: COLORS.textSecondary,
    marginTop: SPACING.XS,
  },
  exact: {
    fontSize: FONTS.SM,
    color: COLORS.textSecondary,
    marginLeft: SPACING.SM,
  },
});
