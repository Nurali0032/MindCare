import type { JSX } from 'react';
import { useCallback } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { COLORS, FONTS, LANGUAGES, RADIUS, SPACING } from '../constants';
import type { Language } from '../types';

interface LanguageSelectorProps {
  onSelect?: (language: Language) => void;
}

export function LanguageSelector({
  onSelect,
}: LanguageSelectorProps): JSX.Element {
  const { i18n } = useTranslation();
  const activeLanguage = i18n.language as Language;

  const handleSelect = useCallback(
    (language: Language) => {
      void i18n.changeLanguage(language);
      onSelect?.(language);
    },
    [i18n, onSelect],
  );

  return (
    <View style={styles.row}>
      {LANGUAGES.map((language) => {
        const isActive = language === activeLanguage;
        return (
          <Pressable
            key={language}
            onPress={() => handleSelect(language)}
            style={[styles.item, isActive && styles.itemActive]}
            accessibilityRole="button"
            accessibilityState={{ selected: isActive }}
            accessibilityLabel={language.toUpperCase()}
          >
            <Text style={[styles.label, isActive && styles.labelActive]}>
              {language.toUpperCase()}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignSelf: 'center',
    backgroundColor: COLORS.white,
    borderRadius: RADIUS.FULL,
    overflow: 'hidden',
  },
  item: {
    paddingVertical: SPACING.SM,
    paddingHorizontal: SPACING.LG,
  },
  itemActive: {
    backgroundColor: COLORS.primary,
  },
  label: {
    fontSize: FONTS.MD,
    fontWeight: 'bold',
    color: COLORS.textSecondary,
  },
  labelActive: {
    color: COLORS.white,
  },
});
