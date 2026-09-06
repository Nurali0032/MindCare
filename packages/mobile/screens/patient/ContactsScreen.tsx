import type { JSX } from 'react';
import { useCallback, useMemo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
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
  DOCTOR_RELATION,
  FONTS,
  RADIUS,
  SPACING,
  SIZES,
} from '../../constants';
import { useAuthStore } from '../../store/useAuthStore';
import { useFamilyMembers } from '../../api/hooks/useFamily';
import { ContactButton } from '../../components/ContactButton';
import { ErrorBoundary } from '../../components/ErrorBoundary';
import type { FamilyMember } from '../../types';
import type { PatientTabParamList } from '../../navigation/types';

const GRID_COLUMNS = 2;

const RELATION_LABEL_KEYS: Record<string, string> = {
  son: 'relations.son',
  daughter: 'relations.daughter',
  spouse: 'relations.spouse',
  other: 'relations.other',
};

type ContactsScreenProps = BottomTabScreenProps<
  PatientTabParamList,
  'Contacts'
>;

function chunk<T>(items: T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let index = 0; index < items.length; index += size) {
    rows.push(items.slice(index, index + size));
  }
  return rows;
}

export function ContactsScreen(_props: ContactsScreenProps): JSX.Element {
  const { t } = useTranslation();
  // Only used as an "is signed in" flag — /users/my-family is auth-based.
  const patientId = useAuthStore(
    (state) => state.user?.linkedPatientId ?? state.user?.id ?? null,
  );
  const familyQuery = useFamilyMembers(patientId ?? undefined);

  const sections = useMemo(() => {
    const members = familyQuery.data ?? [];
    const family = members.filter(
      (member) => member.relation.toLowerCase() !== DOCTOR_RELATION,
    );
    const doctors = members.filter(
      (member) => member.relation.toLowerCase() === DOCTOR_RELATION,
    );
    return {
      familyRows: chunk<FamilyMember>(family, GRID_COLUMNS),
      doctorRows: chunk<FamilyMember>(doctors, GRID_COLUMNS),
    };
  }, [familyQuery.data]);

  const resolveRoleLabel = useCallback(
    (relation: string) => {
      const normalizedRelation = relation.trim().toLowerCase();
      if (normalizedRelation === DOCTOR_RELATION) {
        return t('contacts.doctor');
      }
      const labelKey = RELATION_LABEL_KEYS[normalizedRelation];
      return labelKey !== undefined ? t(labelKey) : t('relations.other');
    },
    [t],
  );

  const handleRefresh = useCallback(() => {
    void familyQuery.refetch();
  }, [familyQuery]);

  const renderRow = useCallback(
    (row: FamilyMember[], keyPrefix: string): JSX.Element => (
      <View style={styles.row} key={keyPrefix}>
        {row.map((member) => (
          <ContactButton
            key={member.id}
            name={member.name}
            role={resolveRoleLabel(member.relation)}
            phone={member.phone}
          />
        ))}
        {row.length < GRID_COLUMNS ? (
          <View style={styles.filler} />
        ) : null}
      </View>
    ),
    [resolveRoleLabel],
  );

  let content: JSX.Element;

  if (familyQuery.isLoading) {
    content = (
      <View style={styles.stateContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.stateText}>{t('common.loading')}</Text>
      </View>
    );
  } else if (familyQuery.isError) {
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
  } else if (sections.familyRows.length === 0 && sections.doctorRows.length === 0) {
    content = (
      <View style={styles.stateContainer}>
        <Text style={styles.stateText}>{t('contacts.title')}</Text>
        <Text style={styles.emptyText}>{t('common.empty')}</Text>
      </View>
    );
  } else {
    content = (
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={familyQuery.isRefetching}
            onRefresh={handleRefresh}
            tintColor={COLORS.primary}
            colors={[COLORS.primary]}
          />
        }
      >
        {sections.familyRows.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>{t('contacts.family')}</Text>
            {sections.familyRows.map((row, rowIndex) =>
              renderRow(row, `family-${rowIndex}`),
            )}
          </>
        )}
        {sections.doctorRows.length > 0 && (
          <>
            <Text style={styles.sectionTitle}>{t('contacts.doctor')}</Text>
            {sections.doctorRows.map((row, rowIndex) =>
              renderRow(row, `doctor-${rowIndex}`),
            )}
          </>
        )}
      </ScrollView>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <Text style={styles.header}>{t('contacts.title')}</Text>
      <ErrorBoundary>{content}</ErrorBoundary>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  header: {
    fontSize: FONTS.XL,
    fontWeight: 'bold',
    color: COLORS.text,
    paddingHorizontal: SPACING.LG,
    paddingTop: SPACING.XL,
    paddingBottom: SPACING.MD,
    alignSelf: 'center',
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    padding: SPACING.LG,
    paddingTop: SPACING.XS,
    alignSelf: 'center',
    width: '100%',
    maxWidth: CONTENT_MAX_WIDTH,
  },
  sectionTitle: {
    fontSize: FONTS.LG,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: SPACING.SM,
    marginTop: SPACING.MD,
  },
  row: {
    flexDirection: 'row',
    gap: SPACING.SM,
    marginBottom: SPACING.SM,
  },
  filler: {
    flex: 1,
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
    fontWeight: 'bold',
    color: COLORS.text,
  },
  emptyText: {
    marginTop: SPACING.SM,
    fontSize: FONTS.LG,
    color: COLORS.textSecondary,
    textAlign: 'center',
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
});
