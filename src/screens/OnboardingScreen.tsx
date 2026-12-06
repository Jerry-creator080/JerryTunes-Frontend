import React, { useState, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  ScrollView,
  FlatList,
  KeyboardAvoidingView,
  Platform,
  Dimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useTheme } from '../theme/useTheme';
import { BrandGradient } from '../components/BrandGradient';
import { JerryTunesLogo } from '../components/JerryTunesLogo';
import {
  COUNTRIES,
  CountryOption,
  MUSIC_LANGUAGES,
  MUSIC_GENRES,
} from '../data/personalizationData';
import { useUserPreferences } from '../context/UserPreferencesContext';

const { width: SCREEN_WIDTH } = Dimensions.get('window');
const GENRE_CARD_WIDTH = Math.floor((SCREEN_WIDTH - 36 - 10) / 2);

interface OnboardingScreenProps {
  isEditing?: boolean;
  onFinishEdit?: () => void;
}

export const OnboardingScreen: React.FC<OnboardingScreenProps> = ({
  isEditing = false,
  onFinishEdit,
}) => {
  const { colors, palette, typography, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const {
    country: savedCountry,
    musicLanguages: savedLanguages,
    musicGenres: savedGenres,
    completeOnboarding,
  } = useUserPreferences();

  const [step, setStep] = useState<1 | 2 | 3 | 4>(1);
  const [selectedCountry, setSelectedCountry] = useState<CountryOption | null>(
    isEditing ? savedCountry : null
  );
  const [countrySearch, setCountrySearch] = useState('');
  const [selectedLanguages, setSelectedLanguages] = useState<string[]>(
    isEditing ? savedLanguages : []
  );
  const [showOtherLangInput, setShowOtherLangInput] = useState(false);
  const [otherLangText, setOtherLangText] = useState('');
  const [selectedGenres, setSelectedGenres] = useState<string[]>(
    isEditing ? savedGenres : []
  );
  const [saving, setSaving] = useState(false);

  const accentTextColor = isDark ? palette.brandRoseSoft : palette.brandMagentaDeep;

  const filteredCountries = useMemo(() => {
    const q = countrySearch.trim().toLowerCase();
    if (!q) return COUNTRIES;
    return COUNTRIES.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.code.toLowerCase().includes(q)
    );
  }, [countrySearch]);

  const customLanguages = useMemo(
    () =>
      selectedLanguages.filter(
        (lang) => !MUSIC_LANGUAGES.some((opt) => opt.id.toLowerCase() === lang.toLowerCase())
      ),
    [selectedLanguages]
  );

  const hapticTap = () => {
    if (Platform.OS !== 'web') {
      Haptics.selectionAsync().catch(() => {});
    }
  };

  const toggleLanguage = (id: string) => {
    hapticTap();
    setSelectedLanguages((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleAddOtherLanguage = () => {
    const clean = otherLangText.trim();
    if (!clean) return;
    hapticTap();
    const formatted = clean.charAt(0).toUpperCase() + clean.slice(1);
    setSelectedLanguages((prev) =>
      prev.some((l) => l.toLowerCase() === formatted.toLowerCase())
        ? prev
        : [...prev, formatted]
    );
    setOtherLangText('');
    setShowOtherLangInput(false);
  };

  const toggleGenre = (id: string) => {
    hapticTap();
    setSelectedGenres((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleFinish = async () => {
    if (saving) return;
    setSaving(true);
    try {
      await completeOnboarding({
        country: selectedCountry,
        musicLanguages: selectedLanguages,
        musicGenres: selectedGenres,
      });
      if (onFinishEdit) {
        onFinishEdit();
      }
    } finally {
      setSaving(false);
    }
  };

  const progressPercent = (step / 4) * 100;
  const bottomSafePad = Math.max(insets.bottom, 18);

  return (
    <KeyboardAvoidingView
      style={[
        styles.container,
        {
          backgroundColor: colors.background,
          paddingTop: insets.top + 8,
          paddingBottom: bottomSafePad,
        },
      ]}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {/* Top Bar */}
      <View style={styles.topBar}>
        {step > 1 ? (
          <TouchableOpacity
            style={[styles.backCircle, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={() => setStep((s) => (s > 1 ? ((s - 1) as 1 | 2 | 3 | 4) : 1))}
            activeOpacity={0.75}
            accessibilityLabel="Previous step"
          >
            <Ionicons name="chevron-back" size={20} color={colors.text} />
          </TouchableOpacity>
        ) : isEditing && onFinishEdit ? (
          <TouchableOpacity
            style={[styles.backCircle, { backgroundColor: colors.surface, borderColor: colors.border }]}
            onPress={onFinishEdit}
            activeOpacity={0.75}
            accessibilityLabel="Close preferences"
          >
            <Ionicons name="close" size={20} color={colors.text} />
          </TouchableOpacity>
        ) : (
          <View style={styles.topLogoWrap}>
            <JerryTunesLogo size="sm" isDark={isDark} />
          </View>
        )}

        <View style={styles.stepIndicatorWrap}>
          <Text style={[styles.stepBadgeText, { color: colors.textSecondary }]}>
            Step {step} of 4
          </Text>
        </View>

        {step === 2 || step === 3 ? (
          <TouchableOpacity
            onPress={() => {
              hapticTap();
              setStep((s) => ((s + 1) as 1 | 2 | 3 | 4));
            }}
            style={styles.skipHeaderBtn}
            activeOpacity={0.75}
          >
            <Text style={[styles.skipHeaderText, { color: accentTextColor }]}>Skip</Text>
          </TouchableOpacity>
        ) : (
          <View style={{ width: 52 }} />
        )}
      </View>

      {/* Progress Bar */}
      <View style={[styles.progressTrack, { backgroundColor: colors.surfaceElevated }]}>
        <BrandGradient style={[styles.progressFill, { width: `${progressPercent}%` }]} />
      </View>

      {/* Step Content */}
      {step === 1 && (
        <View style={styles.stepBody}>
          <Text style={[styles.stepTag, { color: accentTextColor }]}>PERSONALIZE REGION</Text>
          <Text style={[styles.questionTitle, { color: colors.text, fontFamily: typography.families.extrabold }]}>
            Which country are you from?
          </Text>
          <Text style={[styles.questionSub, { color: colors.textSecondary }]}>
            Used for local charts, regional artists, and personalized greetings.
          </Text>

          <View
            style={[
              styles.searchBox,
              { backgroundColor: colors.surface, borderColor: colors.border },
            ]}
          >
            <Ionicons name="search" size={18} color={colors.textMuted} style={{ marginRight: 8 }} />
            <TextInput
              style={[styles.searchInput, { color: colors.text }]}
              placeholder="Search your country..."
              placeholderTextColor={colors.textMuted}
              value={countrySearch}
              onChangeText={setCountrySearch}
              autoCapitalize="words"
            />
            {countrySearch.length > 0 && (
              <TouchableOpacity onPress={() => setCountrySearch('')}>
                <Ionicons name="close-circle" size={18} color={colors.textMuted} />
              </TouchableOpacity>
            )}
          </View>

          <FlatList
            data={filteredCountries}
            keyExtractor={(item) => item.code}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.countryListContent}
            renderItem={({ item }) => {
              const isSelected = selectedCountry?.code === item.code;
              return (
                <TouchableOpacity
                  style={[
                    styles.countryRow,
                    {
                      backgroundColor: isSelected ? colors.primarySurface : colors.surface,
                      borderColor: isSelected ? colors.primary : colors.border,
                    },
                  ]}
                  activeOpacity={0.78}
                  onPress={() => {
                    hapticTap();
                    setSelectedCountry(item);
                  }}
                >
                  <Text style={styles.countryFlag}>{item.flag}</Text>
                  <View style={{ flex: 1 }}>
                    <Text
                      style={[
                        styles.countryName,
                        {
                          color: isSelected ? accentTextColor : colors.text,
                          fontFamily: isSelected
                            ? typography.families.bold
                            : typography.families.semibold,
                        },
                      ]}
                    >
                      {item.name}
                    </Text>
                    {item.regionHint && (
                      <Text style={[styles.countryHint, { color: colors.textSecondary }]} numberOfLines={1}>
                        {item.regionHint}
                      </Text>
                    )}
                  </View>
                  {isSelected ? (
                    <Ionicons name="checkmark-circle" size={22} color={colors.primary} />
                  ) : (
                    <View style={[styles.radioEmpty, { borderColor: colors.border }]} />
                  )}
                </TouchableOpacity>
              );
            }}
          />
        </View>
      )}

      {step === 2 && (
        <ScrollView
          style={styles.stepBody}
          contentContainerStyle={styles.scrollStepContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={[styles.stepTag, { color: accentTextColor }]}>MUSIC LANGUAGES</Text>
          <Text style={[styles.questionTitle, { color: colors.text, fontFamily: typography.families.extrabold }]}>
            Which languages do you enjoy listening to?
          </Text>
          <Text style={[styles.questionSub, { color: colors.textSecondary }]}>
            Choose the languages of songs you enjoy. This will not change the app interface language.
          </Text>

          <View style={styles.chipsWrap}>
            {MUSIC_LANGUAGES.map((lang) => {
              const active = selectedLanguages.includes(lang.id);
              return (
                <TouchableOpacity
                  key={lang.id}
                  onPress={() => toggleLanguage(lang.id)}
                  activeOpacity={0.8}
                  style={styles.chipTouch}
                >
                  {active ? (
                    <BrandGradient style={styles.chipActive}>
                      <Text style={[styles.chipTitleActive, { fontFamily: typography.families.bold }]}>
                        {lang.label}
                      </Text>
                      {lang.nativeLabel && (
                        <Text style={styles.chipSubActive}>{lang.nativeLabel}</Text>
                      )}
                    </BrandGradient>
                  ) : (
                    <View
                      style={[
                        styles.chipIdle,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                    >
                      <Text style={[styles.chipTitleIdle, { color: colors.text, fontFamily: typography.families.semibold }]}>
                        {lang.label}
                      </Text>
                      {lang.nativeLabel && (
                        <Text style={[styles.chipSubIdle, { color: colors.textMuted }]}>
                          {lang.nativeLabel}
                        </Text>
                      )}
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}

            {/* Custom "Other" languages already added */}
            {customLanguages.map((customLang) => (
              <TouchableOpacity
                key={`custom-${customLang}`}
                onPress={() => toggleLanguage(customLang)}
                activeOpacity={0.8}
                style={styles.chipTouch}
              >
                <BrandGradient style={styles.chipActive}>
                  <Text style={[styles.chipTitleActive, { fontFamily: typography.families.bold }]}>
                    {customLang}
                  </Text>
                  <Ionicons name="close" size={14} color="#FFFFFF" style={{ marginLeft: 6 }} />
                </BrandGradient>
              </TouchableOpacity>
            ))}

            {/* Other button */}
            <TouchableOpacity
              onPress={() => {
                hapticTap();
                setShowOtherLangInput((v) => !v);
              }}
              activeOpacity={0.8}
              style={styles.chipTouch}
            >
              <View
                style={[
                  styles.chipIdle,
                  {
                    backgroundColor: showOtherLangInput ? colors.primarySurface : colors.surface,
                    borderColor: showOtherLangInput ? colors.primary : colors.border,
                    borderStyle: 'dashed',
                  },
                ]}
              >
                <Ionicons
                  name="add-circle-outline"
                  size={16}
                  color={accentTextColor}
                  style={{ marginRight: 6 }}
                />
                <Text style={[styles.chipTitleIdle, { color: accentTextColor, fontFamily: typography.families.semibold }]}>
                  Other language
                </Text>
              </View>
            </TouchableOpacity>
          </View>

          {showOtherLangInput && (
            <View
              style={[
                styles.otherLangBox,
                { backgroundColor: colors.surface, borderColor: colors.border },
              ]}
            >
              <TextInput
                style={[styles.otherLangInput, { color: colors.text }]}
                placeholder="Type a music language (e.g. Turkish, Tamil)..."
                placeholderTextColor={colors.textMuted}
                value={otherLangText}
                onChangeText={setOtherLangText}
                onSubmitEditing={handleAddOtherLanguage}
                returnKeyType="done"
                autoFocus
              />
              <TouchableOpacity onPress={handleAddOtherLanguage} style={styles.otherAddBtnWrap}>
                <BrandGradient style={styles.otherAddBtn}>
                  <Text style={styles.otherAddText}>Add</Text>
                </BrandGradient>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      )}

      {step === 3 && (
        <ScrollView
          style={styles.stepBody}
          contentContainerStyle={styles.scrollStepContent}
          showsVerticalScrollIndicator={false}
        >
          <Text style={[styles.stepTag, { color: accentTextColor }]}>MUSIC TASTE</Text>
          <Text style={[styles.questionTitle, { color: colors.text, fontFamily: typography.families.extrabold }]}>
            What kind of music do you enjoy?
          </Text>
          <Text style={[styles.questionSub, { color: colors.textSecondary }]}>
            Pick one or more genres you like. You can skip or update these anytime in Settings.
          </Text>

          <View style={styles.genresGrid}>
            {MUSIC_GENRES.map((genre) => {
              const active = selectedGenres.includes(genre.id);
              return (
                <TouchableOpacity
                  key={genre.id}
                  onPress={() => toggleGenre(genre.id)}
                  activeOpacity={0.82}
                  style={styles.genreCardWrap}
                >
                  {active ? (
                    <BrandGradient style={styles.genreCardActive}>
                      <View style={styles.genreIconCircleActive}>
                        <Ionicons name={genre.icon as any} size={18} color="#FFFFFF" />
                      </View>
                      <Text style={[styles.genreLabelActive, { fontFamily: typography.families.bold }]}>
                        {genre.label}
                      </Text>
                    </BrandGradient>
                  ) : (
                    <View
                      style={[
                        styles.genreCardIdle,
                        { backgroundColor: colors.surface, borderColor: colors.border },
                      ]}
                    >
                      <View style={[styles.genreIconCircleIdle, { backgroundColor: colors.primarySurface }]}>
                        <Ionicons name={genre.icon as any} size={18} color={accentTextColor} />
                      </View>
                      <Text
                        style={[
                          styles.genreLabelIdle,
                          { color: colors.text, fontFamily: typography.families.semibold },
                        ]}
                      >
                        {genre.label}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>
      )}

      {step === 4 && (
        <ScrollView
          style={styles.stepBody}
          contentContainerStyle={styles.scrollStepContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.finishHero}>
            <BrandGradient style={styles.finishIconCircle}>
              <Ionicons name="sparkles" size={32} color="#FFFFFF" />
            </BrandGradient>
            <Text style={[styles.questionTitle, { color: colors.text, fontFamily: typography.families.extrabold, textAlign: 'center' }]}>
              Your JerryTunes is Ready
            </Text>
            <Text style={[styles.questionSub, { color: colors.textSecondary, textAlign: 'center' }]}>
              Home recommendations, local artists, and discovery will adapt to your taste.
            </Text>
          </View>

          <View style={[styles.summaryCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
            <View style={[styles.summaryRow, { borderBottomColor: colors.border }]}>
              <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>Country</Text>
              <Text style={[styles.summaryValue, { color: colors.text, fontFamily: typography.families.semibold }]}>
                {selectedCountry ? `${selectedCountry.flag} ${selectedCountry.name}` : 'Global (Not set)'}
              </Text>
            </View>
            <View style={[styles.summaryRow, { borderBottomColor: colors.border }]}>
              <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>Music Languages</Text>
              <Text style={[styles.summaryValue, { color: colors.text, fontFamily: typography.families.semibold }]}>
                {selectedLanguages.length > 0 ? selectedLanguages.join(', ') : 'All languages'}
              </Text>
            </View>
            <View style={[styles.summaryRow, { borderBottomWidth: 0 }]}>
              <Text style={[styles.summaryLabel, { color: colors.textSecondary }]}>Favorite Genres</Text>
              <Text style={[styles.summaryValue, { color: colors.text, fontFamily: typography.families.semibold }]}>
                {selectedGenres.length > 0 ? selectedGenres.join(', ') : 'Open discovery'}
              </Text>
            </View>
          </View>
        </ScrollView>
      )}

      {/* Bottom Primary Action */}
      <View style={styles.footerArea}>
        {step < 4 ? (
          <TouchableOpacity
            onPress={() => {
              hapticTap();
              setStep((s) => ((s + 1) as 1 | 2 | 3 | 4));
            }}
            activeOpacity={0.86}
            disabled={step === 1 && !selectedCountry}
            style={[
              styles.primaryBtnWrap,
              step === 1 && !selectedCountry && { opacity: 0.45 },
            ]}
          >
            <BrandGradient style={styles.primaryBtn}>
              <Text style={[styles.primaryBtnText, { fontFamily: typography.families.bold }]}>
                {step === 1 && !selectedCountry
                  ? 'Select a country to continue'
                  : 'Continue'}
              </Text>
              <Ionicons name="arrow-forward" size={18} color="#FFFFFF" style={{ marginLeft: 8 }} />
            </BrandGradient>
          </TouchableOpacity>
        ) : (
          <TouchableOpacity
            onPress={handleFinish}
            activeOpacity={0.86}
            disabled={saving}
            style={styles.primaryBtnWrap}
          >
            <BrandGradient style={styles.primaryBtn}>
              <Text style={[styles.primaryBtnText, { fontFamily: typography.families.bold }]}>
                {saving ? 'Personalizing...' : isEditing ? 'Save Preferences' : 'Start Listening'}
              </Text>
              <Ionicons name="musical-notes" size={18} color="#FFFFFF" style={{ marginLeft: 8 }} />
            </BrandGradient>
          </TouchableOpacity>
        )}
      </View>
    </KeyboardAvoidingView>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    height: 46,
  },
  topLogoWrap: {
    minWidth: 52,
  },
  backCircle: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 0.75,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepIndicatorWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBadgeText: {
    fontSize: 13,
    fontWeight: '600',
  },
  skipHeaderBtn: {
    minWidth: 52,
    alignItems: 'flex-end',
    paddingVertical: 6,
  },
  skipHeaderText: {
    fontSize: 15,
    fontWeight: '700',
  },
  progressTrack: {
    height: 4,
    marginHorizontal: 16,
    marginTop: 8,
    borderRadius: 2,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 2,
  },
  stepBody: {
    flex: 1,
    paddingHorizontal: 18,
    paddingTop: 20,
  },
  scrollStepContent: {
    paddingBottom: 24,
  },
  stepTag: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.9,
    marginBottom: 6,
  },
  questionTitle: {
    fontSize: 27,
    fontWeight: '800',
    letterSpacing: -0.6,
    lineHeight: 33,
  },
  questionSub: {
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
    marginBottom: 18,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
    borderRadius: 16,
    borderWidth: 0.75,
    paddingHorizontal: 14,
    marginBottom: 14,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
  },
  countryListContent: {
    paddingBottom: 18,
    gap: 8,
  },
  countryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: 16,
    borderWidth: 1,
  },
  countryFlag: {
    fontSize: 24,
    marginRight: 12,
  },
  countryName: {
    fontSize: 15.5,
  },
  countryHint: {
    fontSize: 12,
    marginTop: 2,
  },
  radioEmpty: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
  },
  chipsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  chipTouch: {
    borderRadius: 18,
    overflow: 'hidden',
  },
  chipActive: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 18,
  },
  chipIdle: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderRadius: 18,
    borderWidth: 0.75,
  },
  chipTitleActive: {
    color: '#FFFFFF',
    fontSize: 14.5,
  },
  chipSubActive: {
    color: 'rgba(255, 255, 255, 0.85)',
    fontSize: 12,
    marginLeft: 6,
  },
  chipTitleIdle: {
    fontSize: 14.5,
  },
  chipSubIdle: {
    fontSize: 12,
    marginLeft: 6,
  },
  otherLangBox: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 16,
    borderRadius: 16,
    borderWidth: 0.75,
    paddingLeft: 14,
    paddingRight: 6,
    paddingVertical: 6,
  },
  otherLangInput: {
    flex: 1,
    fontSize: 14.5,
    paddingVertical: 6,
  },
  otherAddBtnWrap: {
    borderRadius: 12,
    overflow: 'hidden',
  },
  otherAddBtn: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: 12,
  },
  otherAddText: {
    color: '#FFFFFF',
    fontSize: 13.5,
    fontWeight: '700',
  },
  genresGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  genreCardWrap: {
    width: GENRE_CARD_WIDTH,
    borderRadius: 18,
    overflow: 'hidden',
  },
  genreCardActive: {
    padding: 14,
    minHeight: 84,
    justifyContent: 'space-between',
    borderRadius: 18,
  },
  genreCardIdle: {
    padding: 14,
    minHeight: 84,
    justifyContent: 'space-between',
    borderRadius: 18,
    borderWidth: 0.75,
  },
  genreIconCircleActive: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.22)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  genreIconCircleIdle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  genreLabelActive: {
    color: '#FFFFFF',
    fontSize: 14.5,
  },
  genreLabelIdle: {
    fontSize: 14.5,
  },
  finishHero: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  finishIconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  summaryCard: {
    borderRadius: 22,
    borderWidth: 0.75,
    paddingHorizontal: 16,
    marginTop: 10,
  },
  summaryRow: {
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.5,
    marginBottom: 4,
    textTransform: 'uppercase',
  },
  summaryValue: {
    fontSize: 15,
    lineHeight: 21,
  },
  footerArea: {
    paddingHorizontal: 18,
    paddingTop: 10,
    paddingBottom: 8,
  },
  primaryBtnWrap: {
    borderRadius: 26,
    overflow: 'hidden',
  },
  primaryBtn: {
    height: 52,
    borderRadius: 26,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
});

