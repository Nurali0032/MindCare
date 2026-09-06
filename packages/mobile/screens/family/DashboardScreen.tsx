import type { JSX } from 'react';
import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type RefObject,
} from 'react';
import {
  ActivityIndicator,
  FlatList,
  type ListRenderItemInfo,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import MapView from 'react-native-maps';
import Ionicons from '@expo/vector-icons/Ionicons';
import { useTranslation } from 'react-i18next';
import type { BottomTabScreenProps } from '@react-navigation/bottom-tabs';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  COLORS,
  CONTENT_MAX_WIDTH,
  FONTS,
  MAP_EDGE_PADDING,
  MAP_HEIGHT,
  ONLINE_WINDOW_MS,
  RADIUS,
  REGION_LATITUDE_DELTA,
  REGION_LONGITUDE_DELTA,
  SPACING,
  SIZES,
} from '../../constants';
import { useAuthStore } from '../../store/useAuthStore';
import { useActivityFeed } from '../../api/hooks/useActivity';
import { usePatient } from '../../api/hooks/usePatients';
import { usePatientLocation } from '../../api/hooks/useLocation';
import { ActivityFeedItem } from '../../components/ActivityFeedItem';
import { CreateTaskModal } from '../../components/CreateTaskModal';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import { FabButton } from '../../components/FAB';
import { PatientLocationMarker } from '../../components/PatientLocationMarker';
import type { ActivityEvent, Location as LocationPoint } from '../../types';
import type { FamilyTabParamList } from '../../navigation/types';
import { navigationRef } from '../../navigation/navigationRef';

type DashboardScreenProps = BottomTabScreenProps<FamilyTabParamList, 'Dashboard'>;

function pickLatestLocation(items: LocationPoint[]): LocationPoint | undefined {
  return items.reduce<LocationPoint | undefined>(
    (latest, item) =>
      latest === undefined || new Date(item.recordedAt) > new Date(latest.recordedAt)
        ? item
        : latest,
    undefined,
  );
}

interface DashboardHeaderProps {
  patientName: string;
  isOnline: boolean;
  latestLocation: LocationPoint | undefined;
  mapRef: RefObject<MapView | null>;
  hasFeedError: boolean;
  onRetry: () => void;
  eventCount: number;
  onOpenSafeZone: () => void;
}

const DashboardHeader = memo(function DashboardHeader({
  patientName,
  isOnline,
  latestLocation,
  mapRef,
  hasFeedError,
  onRetry,
  eventCount,
  onOpenSafeZone,
}: DashboardHeaderProps): JSX.Element {
  const { t } = useTranslation();
  return (
    <>
      <View style={styles.headerCard}>
        <Text style={styles.patientName} numberOfLines={1}>
          {patientName}
        </Text>
        <View style={[styles.badge, !isOnline && styles.badgeOffline]}>
          <View style={[styles.badgeDot, !isOnline && styles.badgeDotOffline]} />
          <Text style={[styles.badgeLabel, !isOnline && styles.badgeLabelOffline]}>
            {isOnline ? t('status.online') : t('status.offline')}
          </Text>
        </View>
        <Pressable
          onPress={onOpenSafeZone}
          style={styles.safeZoneButton}
          accessibilityRole="button"
          accessibilityLabel={t('safezone.adjust')}
        >
          <Ionicons name="shield-checkmark-outline" size={22} color={COLORS.primary} />
        </Pressable>
      </View>

      {latestLocation !== undefined ? (
        <View style={styles.mapCard}>
          <MapView
            ref={mapRef}
            style={styles.map}
            initialRegion={{
              latitude: latestLocation.latitude,
              longitude: latestLocation.longitude,
              latitudeDelta: REGION_LATITUDE_DELTA,
              longitudeDelta: REGION_LONGITUDE_DELTA,
            }}
            scrollEnabled={false}
            rotateEnabled={false}
            pitchEnabled={false}
            toolbarEnabled={false}
            showsCompass={false}
          >
            <PatientLocationMarker
              latitude={latestLocation.latitude}
              longitude={latestLocation.longitude}
            />
          </MapView>
        </View>
      ) : (
        <View style={[styles.mapCard, styles.mapPlaceholder]}>
          <Ionicons
            name="location-outline"
            size={FONTS.XXL}
            color={COLORS.textSecondary}
          />
          <Text style={styles.placeholderText}>{t('location.unavailable')}</Text>
        </View>
      )}

      {hasFeedError ? (
        <View style={styles.feedErrorCard}>
          <Text style={styles.errorText}>{t('errors.server_error')}</Text>
          <Pressable
            onPress={onRetry}
            style={styles.retryButton}
            accessibilityRole="button"
            accessibilityLabel={t('common.retry')}
          >
            <Text style={styles.retryLabel}>{t('common.retry')}</Text>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={styles.sectionRow}>
            <Text style={styles.sectionTitle}>{t('activity.today')}</Text>
            <View style={styles.countBadge}>
              <Text style={styles.countLabel}>{eventCount}</Text>
            </View>
          </View>
          {eventCount === 0 && (
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyText}>{t('activity.empty')}</Text>
            </View>
          )}
        </>
      )}
    </>
  );
});

export function DashboardScreen(_props: DashboardScreenProps): JSX.Element {
  const { t } = useTranslation();
  const patientId = useAuthStore((state) => state.user?.linkedPatientId);
  const patientQuery = usePatient(patientId);
  const locationQuery = usePatientLocation(patientId);
  const activityQuery = useActivityFeed(patientId);

  const [isTaskModalVisible, setIsTaskModalVisible] = useState(false);

  const mapRef = useRef<MapView | null>(null);
  const latestLocation = useMemo(
    () => pickLatestLocation(locationQuery.data ?? []),
    [locationQuery.data],
  );

  const isOnline = useMemo(() => {
    if (latestLocation === undefined) {
      return false;
    }
    return (
      Date.now() - new Date(latestLocation.recordedAt).getTime() < ONLINE_WINDOW_MS
    );
  }, [latestLocation]);

  useEffect(() => {
    if (latestLocation !== undefined && mapRef.current !== null) {
      mapRef.current.fitToCoordinates(
        [
          {
            latitude: latestLocation.latitude,
            longitude: latestLocation.longitude,
          },
        ],
        {
          edgePadding: {
            top: MAP_EDGE_PADDING,
            right: MAP_EDGE_PADDING,
            bottom: MAP_EDGE_PADDING,
            left: MAP_EDGE_PADDING,
          },
          animated: true,
        },
      );
    }
  }, [latestLocation]);

  const events = activityQuery.data?.items ?? [];

  const handleRefresh = useCallback(() => {
    void activityQuery.refetch();
  }, [activityQuery.refetch]);

  const handleRetryAll = useCallback(() => {
    void activityQuery.refetch();
    void patientQuery.refetch();
    void locationQuery.refetch();
  }, [activityQuery.refetch, patientQuery.refetch, locationQuery.refetch]);

  const openTaskModal = useCallback(() => setIsTaskModalVisible(true), []);
  const closeTaskModal = useCallback(() => setIsTaskModalVisible(false), []);

  const eventKeyExtractor = useCallback((item: ActivityEvent) => item.id, []);

  const renderEvent = useCallback(
    ({ item, index }: ListRenderItemInfo<ActivityEvent>) => (
      <ActivityFeedItem event={item} isLast={index === events.length - 1} />
    ),
    [events.length],
  );

  const isLoading =
    activityQuery.isLoading && patientQuery.isLoading && locationQuery.isLoading;

  let content: JSX.Element;

  if (isLoading) {
    content = (
      <View style={styles.stateContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.stateText}>{t('common.loading')}</Text>
      </View>
    );
  } else {
    content = (
      <FlatList
        style={styles.list}
        contentContainerStyle={styles.listContent}
        data={events}
        keyExtractor={eventKeyExtractor}
        renderItem={renderEvent}
        initialNumToRender={10}
        ListHeaderComponent={
          <DashboardHeader
            patientName={patientQuery.data?.name ?? ''}
            isOnline={isOnline}
            latestLocation={latestLocation}
            mapRef={mapRef}
            hasFeedError={activityQuery.isError}
            onRetry={handleRetryAll}
            eventCount={events.length}
            onOpenSafeZone={() => {
              if (patientId) navigationRef.navigate('SafeZoneSetup', { patientId });
            }}
          />
        }
        refreshControl={
          <RefreshControl
            refreshing={activityQuery.isRefetching}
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
      <ErrorBoundary>{content}</ErrorBoundary>
      {typeof patientId === 'string' && patientId.length > 0 && (
        <>
          <FabButton onPress={openTaskModal} accessibilityLabel={t('actions.add')} />
          <CreateTaskModal
            visible={isTaskModalVisible}
            patientId={patientId}
            onClose={closeTaskModal}
          />
        </>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  list: {
    flex: 1,
  },
  listContent: {
    padding: SPACING.LG,
    paddingBottom: SIZES.FAB_SIZE + SPACING.XL * 2,
    alignSelf: 'center',
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
  },
  headerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.SM,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.LG,
    padding: SPACING.MD,
    marginBottom: SPACING.SM,
  },
  patientName: {
    flex: 1,
    fontSize: FONTS.LG,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: SPACING.XS,
    backgroundColor: COLORS.successBackground,
    borderRadius: RADIUS.FULL,
    paddingHorizontal: SPACING.SM,
    paddingVertical: SPACING.XS,
  },
  badgeOffline: {
    backgroundColor: COLORS.background,
  },
  badgeDot: {
    width: SIZES.ACTIVITY_DOT / 2 + SIZES.ACTIVITY_DOT / 4,
    height: SIZES.ACTIVITY_DOT / 2 + SIZES.ACTIVITY_DOT / 4,
    borderRadius: RADIUS.FULL,
    backgroundColor: COLORS.accent,
  },
  badgeDotOffline: {
    backgroundColor: COLORS.textSecondary,
  },
  badgeLabel: {
    fontSize: FONTS.SM,
    fontWeight: 'bold',
    color: COLORS.primary,
  },
  badgeLabelOffline: {
    color: COLORS.textSecondary,
  },
  safeZoneButton: {
    width: 44,
    height: 44,
    borderRadius: RADIUS.FULL,
    backgroundColor: COLORS.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mapCard: {
    height: MAP_HEIGHT,
    borderRadius: RADIUS.LG,
    overflow: 'hidden',
    backgroundColor: COLORS.white,
    marginBottom: SPACING.SM,
  },
  map: {
    flex: 1,
  },
  mapPlaceholder: {
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: COLORS.background,
    gap: SPACING.SM,
  },
  placeholderText: {
    fontSize: FONTS.MD,
    color: COLORS.textSecondary,
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: SPACING.MD,
    marginBottom: SPACING.SM,
  },
  sectionTitle: {
    flex: 1,
    fontSize: FONTS.LG,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  countBadge: {
    minWidth: SIZES.ACTIVITY_DOT * 2,
    height: SIZES.ACTIVITY_DOT * 2,
    paddingHorizontal: SPACING.SM,
    borderRadius: RADIUS.FULL,
    backgroundColor: COLORS.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  countLabel: {
    color: COLORS.white,
    fontSize: FONTS.SM,
    fontWeight: 'bold',
  },
  emptyContainer: {
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.LG,
    paddingVertical: SPACING.XL,
    alignItems: 'center',
  },
  emptyText: {
    fontSize: FONTS.MD,
    color: COLORS.textSecondary,
  },
  feedErrorCard: {
    marginTop: SPACING.MD,
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.LG,
    padding: SPACING.LG,
    alignItems: 'center',
  },
  errorText: {
    fontSize: FONTS.MD,
    fontWeight: 'bold',
    color: COLORS.danger,
    textAlign: 'center',
    marginBottom: SPACING.MD,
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
});
