import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  Switch,
  Alert,
  Linking,
  Platform,
  Share,
  Modal,
  TextInput,
  TouchableWithoutFeedback,
} from 'react-native';
import Slider from '@react-native-community/slider';
import { File } from 'expo-file-system';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useThemeContext, ThemeStyle } from '../context/ThemeContext';
import { useTheme } from '../theme/useTheme';
import { useSleepTimer } from '../context/SleepTimerContext';
import { useOffline } from '../context/OfflineContext';
import { useLibrary } from '../context/LibraryContext';
import { useAudioSettings, AudioQuality } from '../context/AudioSettingsContext';
import { Ionicons } from '@expo/vector-icons';
import { ActionSheet } from '../components/ActionSheet';
import { SleepTimerModal } from '../components/SleepTimerModal';
import { BrandGradient } from '../components/BrandGradient';
import { JerryTunesLogo } from '../components/JerryTunesLogo';
import { OnboardingScreen } from './OnboardingScreen';
import { useUserPreferences } from '../context/UserPreferencesContext';
import { useNavigation } from '@react-navigation/native';
import { getMiniPlayerBottomOffset } from '../navigation/MainNavigator';

export const SettingsScreen = () => {
  const { colors, palette, typography } = useTheme();
  const {
    themePreference,
    setThemePreference,
    themeStyle,
    setThemeStyle,
    glassOpacity,
    setGlassOpacity,
    isDark,
    getGlassStyle,
  } = useThemeContext();

  const insets = useSafeAreaInsets();
  const navigation = useNavigation<any>();

  const { remainingMinutes, isEndOfTrack, timerEndMs } = useSleepTimer();
  const { isOfflineOnly, setOfflineOnly, offlineTracks, downloadedAlbums } = useOffline();
  const { favorites, playlists, importLibraryBackup } = useLibrary();
  const { country, musicLanguages, musicGenres } = useUserPreferences();
  const {
    streamingQuality,
    downloadQuality,
    equalizerPreset,
    setStreamingQuality,
    setDownloadQuality,
    setEqualizerPreset,
    getQualityLabel,
    getPresetLabel,
  } = useAudioSettings();

  const [showSleepTimerModal, setShowSleepTimerModal] = useState(false);
  const [showStreamQualityModal, setShowStreamQualityModal] = useState(false);
  const [showDownloadQualityModal, setShowDownloadQualityModal] = useState(false);
  const [showEqModal, setShowEqModal] = useState(false);
  const [showBackupModal, setShowBackupModal] = useState(false);
  const [showPrefsModal, setShowPrefsModal] = useState(false);
  const [restoreJsonText, setRestoreJsonText] = useState('');

  const accentTextColor = isDark ? palette.brandRoseSoft : palette.brandMagentaDeep;
  const scrollBottomPad = getMiniPlayerBottomOffset(insets.bottom) + 84;

  const themeStyles: {
    id: ThemeStyle;
    name: string;
    subtitle: string;
    icon: keyof typeof Ionicons.glyphMap;
  }[] = [
    {
      id: 'liquid_glass',
      name: 'Liquid Glass',
      subtitle: 'Translucent glass surfaces, specular borders & depth',
      icon: 'water-outline',
    },
    {
      id: 'ios',
      name: 'iOS Inspired',
      subtitle: 'Clean Apple layers, subtle translucency & soft curves',
      icon: 'phone-portrait-outline',
    },
    {
      id: 'macos',
      name: 'macOS Inspired',
      subtitle: 'Desktop-style panels, refined spacing & depth',
      icon: 'laptop-outline',
    },
    {
      id: 'classic',
      name: 'Classic JerryTunes',
      subtitle: 'Solid high-contrast expressive cards',
      icon: 'cube-outline',
    },
  ];

  const colorSchemes = [
    { id: 'dark' as const, label: 'Dark', icon: 'moon-outline' as const },
    { id: 'light' as const, label: 'Light', icon: 'sunny-outline' as const },
    { id: 'system' as const, label: 'System', icon: 'hardware-chip-outline' as const },
  ];

  const opacityPresets = [
    { label: '35%', value: 0.35 },
    { label: '55%', value: 0.55 },
    { label: '75%', value: 0.75 },
    { label: '90%', value: 0.90 },
    { label: '100%', value: 1.0 },
  ];

  const qualityOptions = (onSelect: (q: AudioQuality) => void) => [
    { label: 'Normal (128 kbps) — Data Saver', onPress: () => onSelect('normal') },
    { label: 'High (256 kbps) — Standard High Quality', onPress: () => onSelect('high') },
    { label: 'Ultra HD (320 kbps) — Studio Master Quality', onPress: () => onSelect('ultra') },
  ];

  const eqOptions = [
    { label: 'Flat (Balanced)', onPress: () => setEqualizerPreset('flat') },
    { label: 'Bass Boost (Punchy Low-end)', onPress: () => setEqualizerPreset('bass_boost') },
    { label: 'Vocal Clarity (Crisp Vocals)', onPress: () => setEqualizerPreset('vocal') },
    { label: 'Acoustic (Warm Instruments)', onPress: () => setEqualizerPreset('acoustic') },
    { label: 'Rock & Drive (Mid-forward Energy)', onPress: () => setEqualizerPreset('rock') },
    { label: 'Electronic / Dance (Sub-bass & Treble)', onPress: () => setEqualizerPreset('electronic') },
    { label: 'Classical / Orchestral (Dynamic Range)', onPress: () => setEqualizerPreset('classical') },
  ];

  const handleShare = async () => {
    if (Platform.OS === 'web') {
      window.alert('Share JerryTunes: https://jerrytunes.app');
    } else {
      try {
        await Share.share({
          message: 'Check out JerryTunes — stream & download your favorite music!',
          title: 'JerryTunes',
        });
      } catch {
        // Ignored
      }
    }
  };

  const handleBackupSummary = () => {
    setRestoreJsonText('');
    setShowBackupModal(true);
  };

  const handleExportBackup = () => {
    const payload = JSON.stringify(
      {
        version: 1,
        exportedAt: new Date().toISOString(),
        favorites,
        playlists,
      },
      null,
      2
    );
    Share.share({ message: payload, title: 'JerryTunes Library Backup' }).catch(() => {});
  };

  const handlePickBackupFile = async () => {
    try {
      const picked = await File.pickFileAsync({
        mimeTypes: ['application/json', 'text/plain'],
        multipleFiles: false,
      });
      const file = Array.isArray(picked) ? picked[0] : picked;
      if (!file) return;
      const content = await file.text();
      const result = await importLibraryBackup(content);
      setShowBackupModal(false);
      Alert.alert(
        'Backup Restored',
        `Imported ${result.favoritesAdded} favorite(s) and ${result.playlistsAdded} playlist(s).`
      );
    } catch (e: any) {
      if (e?.message && !String(e.message).toLowerCase().includes('cancel')) {
        Alert.alert('Restore Failed', e.message || 'Could not read the selected backup file.');
      }
    }
  };

  const handlePasteRestore = async () => {
    if (!restoreJsonText.trim()) {
      Alert.alert('Empty Backup', 'Paste your JSON backup text or choose a .json file above.');
      return;
    }
    try {
      const result = await importLibraryBackup(restoreJsonText.trim());
      setShowBackupModal(false);
      setRestoreJsonText('');
      Alert.alert(
        'Backup Restored',
        `Imported ${result.favoritesAdded} favorite(s) and ${result.playlistsAdded} playlist(s).`
      );
    } catch (e: any) {
      Alert.alert('Invalid JSON', e?.message || 'Could not parse backup JSON.');
    }
  };

  const handleRate = () => {
    if (Platform.OS === 'web') {
      window.alert('Thank you for using JerryTunes!');
    } else {
      Alert.alert('Rate App', 'Thank you for rating JerryTunes 5 stars!');
    }
  };

  const handleFeedback = () => {
    Linking.openURL('mailto:support@jerrytunes.app').catch(() => {
      Alert.alert('Support', 'Contact us at support@jerrytunes.app');
    });
  };

  const getSleepTimerSummary = () => {
    if (isEndOfTrack) return 'End of song';
    if (remainingMinutes) return `${remainingMinutes} mins left`;
    return 'Off';
  };

  const renderRow = (
    icon: keyof typeof Ionicons.glyphMap,
    title: string,
    subtitle?: string,
    onPress?: () => void,
    badgeColor?: string,
    isLast = false
  ) => (
    <TouchableOpacity
      style={[
        styles.row,
        !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
      ]}
      onPress={onPress}
      activeOpacity={0.72}
    >
      <View style={styles.rowLeft}>
        <View
          style={[
            styles.rowIconBadge,
            { backgroundColor: badgeColor ? `${badgeColor}20` : colors.primarySurface },
          ]}
        >
          <Ionicons name={icon} size={19} color={badgeColor || accentTextColor} />
        </View>
        <View style={{ flex: 1 }}>
          <Text
            style={[
              styles.rowTitle,
              { color: colors.text, fontSize: 15.5, fontFamily: typography.families.semibold },
            ]}
          >
            {title}
          </Text>
          {subtitle && (
            <Text style={[styles.rowSubtitle, { color: accentTextColor }]} numberOfLines={2}>
              {subtitle}
            </Text>
          )}
        </View>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
    </TouchableOpacity>
  );

  return (
    <View style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}>
      {/* Koda-style Header */}
      <View style={styles.navBar}>
        <TouchableOpacity
          onPress={() => navigation.goBack()}
          style={[styles.navBackBtn, { backgroundColor: colors.surface, borderColor: colors.border }]}
          activeOpacity={0.75}
          hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
        >
          <Ionicons name="chevron-back" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text
          style={[
            styles.navTitle,
            { color: colors.text, fontFamily: typography.families.extrabold },
          ]}
        >
          Settings
        </Text>
        <View style={{ width: 38 }} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={{ paddingBottom: scrollBottomPad }}
        showsVerticalScrollIndicator={false}
      >
        {/* Official Brand Hero Card */}
        <View
          style={[
            styles.brandBannerCard,
            { backgroundColor: colors.surface, borderColor: colors.primaryBorder },
          ]}
        >
          <JerryTunesLogo size="md" isDark={isDark} />
          <Text style={[styles.brandBannerSub, { color: colors.textSecondary }]}>
            {favorites.length} liked songs • {playlists.length} playlists • {offlineTracks.length} offline files
          </Text>
        </View>

        {/* Personalization & Region */}
        <Text style={[styles.groupHeader, { color: colors.textSecondary }]}>PERSONALIZATION & REGION</Text>
        <View style={[styles.groupedCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {renderRow(
            'globe-outline',
            'Country & Region',
            country ? `${country.flag} ${country.name}` : 'Not selected',
            () => setShowPrefsModal(true)
          )}
          {renderRow(
            'language-outline',
            'Music Languages',
            musicLanguages.length > 0 ? musicLanguages.join(', ') : 'All music languages',
            () => setShowPrefsModal(true)
          )}
          {renderRow(
            'musical-notes-outline',
            'Favorite Genres',
            musicGenres.length > 0 ? musicGenres.join(', ') : 'Open discovery',
            () => setShowPrefsModal(true),
            undefined,
            true
          )}
        </View>

        {/* Playback & Offline Mode */}
        <Text style={[styles.groupHeader, { color: colors.textSecondary }]}>PLAYBACK & OFFLINE</Text>
        <View style={[styles.groupedCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <View
            style={[
              styles.row,
              { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
            ]}
          >
            <View style={styles.rowLeft}>
              <View
                style={[
                  styles.rowIconBadge,
                  {
                    backgroundColor: isOfflineOnly
                      ? 'rgba(245, 158, 11, 0.16)'
                      : colors.primarySurface,
                  },
                ]}
              >
                <Ionicons
                  name={isOfflineOnly ? 'cloud-offline' : 'cloud-outline'}
                  size={19}
                  color={isOfflineOnly ? palette.amber : accentTextColor}
                />
              </View>
              <View style={{ flex: 1, paddingRight: 8 }}>
                <Text
                  style={[
                    styles.rowTitle,
                    { color: colors.text, fontSize: 15.5, fontFamily: typography.families.semibold },
                  ]}
                >
                  Offline Mode Only
                </Text>
                <Text style={[styles.rowDesc, { color: colors.textSecondary }]}>
                  Only play and show downloaded tracks & albums
                </Text>
              </View>
            </View>
            <Switch
              value={isOfflineOnly}
              onValueChange={setOfflineOnly}
              trackColor={{ false: colors.surfaceElevated, true: colors.primary }}
              thumbColor="#FFFFFF"
            />
          </View>

          {renderRow(
            'moon-outline',
            'Sleep Timer',
            getSleepTimerSummary(),
            () => setShowSleepTimerModal(true),
            timerEndMs || isEndOfTrack ? palette.brandPinkStart : undefined,
            true
          )}
        </View>

        {/* Audio Quality & Sound */}
        <Text style={[styles.groupHeader, { color: colors.textSecondary }]}>AUDIO QUALITY & SOUND</Text>
        <View style={[styles.groupedCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {renderRow(
            'wifi-outline',
            'Streaming Quality',
            getQualityLabel(streamingQuality),
            () => setShowStreamQualityModal(true)
          )}
          {renderRow(
            'download-outline',
            'Download Quality',
            getQualityLabel(downloadQuality),
            () => setShowDownloadQualityModal(true)
          )}
          {renderRow(
            'options-outline',
            'Sound Profile Label',
            `${getPresetLabel(equalizerPreset)} (tag only — device DSP uses Android system EQ)`,
            () => setShowEqModal(true),
            undefined,
            true
          )}
        </View>

        {/* Appearance & Theme */}
        <Text style={[styles.groupHeader, { color: colors.textSecondary }]}>LOOK AND FEEL</Text>

        <View style={[styles.groupedCard, styles.cardPad, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          <Text style={[styles.cardSectionLabel, { color: colors.textSecondary }]}>COLOR MODE</Text>
          <View style={styles.colorSchemeRow}>
            {colorSchemes.map((item) => {
              const isSelected = themePreference === item.id;
              return (
                <TouchableOpacity
                  key={item.id}
                  style={styles.colorSchemeWrap}
                  onPress={() => setThemePreference(item.id)}
                  activeOpacity={0.8}
                >
                  {isSelected ? (
                    <BrandGradient style={styles.colorSchemePill}>
                      <Ionicons name={item.icon} size={16} color="#FFFFFF" style={{ marginRight: 6 }} />
                      <Text style={[styles.colorSchemeText, { color: '#FFFFFF' }]}>{item.label}</Text>
                    </BrandGradient>
                  ) : (
                    <View
                      style={[
                        styles.colorSchemePill,
                        { backgroundColor: colors.surfaceElevated, borderColor: colors.border, borderWidth: 0.75 },
                      ]}
                    >
                      <Ionicons name={item.icon} size={16} color={colors.textSecondary} style={{ marginRight: 6 }} />
                      <Text style={[styles.colorSchemeText, { color: colors.text }]}>{item.label}</Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View
          style={[
            styles.groupedCard,
            styles.cardPad,
            { backgroundColor: colors.surface, borderColor: colors.border, marginTop: 10 },
          ]}
        >
          <Text style={[styles.cardSectionLabel, { color: colors.textSecondary }]}>DESIGN THEME</Text>
          <View style={styles.themeGrid}>
            {themeStyles.map((item) => {
              const isSelected = themeStyle === item.id;
              return (
                <TouchableOpacity
                  key={item.id}
                  style={[
                    styles.themeCard,
                    {
                      backgroundColor: isSelected ? colors.primarySurface : colors.surfaceElevated,
                      borderColor: isSelected ? colors.primary : 'transparent',
                    },
                  ]}
                  onPress={() => setThemeStyle(item.id)}
                  activeOpacity={0.78}
                >
                  <View style={styles.themeCardHeader}>
                    <View
                      style={[
                        styles.themeIconBox,
                        { backgroundColor: isSelected ? colors.primary : colors.surface },
                      ]}
                    >
                      <Ionicons
                        name={item.icon}
                        size={18}
                        color={isSelected ? '#FFFFFF' : accentTextColor}
                      />
                    </View>
                    {isSelected && <Ionicons name="checkmark-circle" size={18} color={colors.primary} />}
                  </View>
                  <Text style={[styles.themeCardTitle, { color: colors.text }]}>{item.name}</Text>
                  <Text style={[styles.themeCardSubtitle, { color: colors.textSecondary }]} numberOfLines={2}>
                    {item.subtitle}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </View>

        <View
          style={[
            styles.groupedCard,
            styles.cardPad,
            { backgroundColor: colors.surface, borderColor: colors.border, marginTop: 10 },
          ]}
        >
          <View style={styles.sliderHeaderRow}>
            <View style={{ flex: 1, paddingRight: 8 }}>
              <Text style={[styles.cardSectionLabel, { color: colors.textSecondary, marginBottom: 2 }]}>
                LIQUID GLASS OPACITY
              </Text>
              <Text style={[styles.sliderDesc, { color: colors.textSecondary }]}>
                Controls translucency of mini-player, nav pill & panels
              </Text>
            </View>
            <View style={[styles.percentageBadge, { backgroundColor: colors.primarySurface }]}>
              <Text style={[styles.percentageText, { color: accentTextColor }]}>
                {Math.round(glassOpacity * 100)}%
              </Text>
            </View>
          </View>

          <Slider
            style={styles.sliderBar}
            minimumValue={0.2}
            maximumValue={1.0}
            step={0.01}
            value={glassOpacity}
            onValueChange={(val) => setGlassOpacity(val)}
            minimumTrackTintColor={colors.primary}
            maximumTrackTintColor={colors.border}
            thumbTintColor={isDark ? palette.brandRoseSoft : colors.primary}
          />

          <View style={styles.presetRow}>
            {opacityPresets.map((preset) => {
              const isSelected = Math.abs(glassOpacity - preset.value) < 0.04;
              return (
                <TouchableOpacity
                  key={preset.label}
                  style={[
                    styles.presetChip,
                    {
                      borderColor: isSelected ? colors.primary : colors.border,
                      backgroundColor: isSelected ? colors.primarySurface : 'transparent',
                    },
                  ]}
                  onPress={() => setGlassOpacity(preset.value)}
                  activeOpacity={0.75}
                >
                  <Text
                    style={[
                      styles.presetChipText,
                      { color: isSelected ? accentTextColor : colors.textSecondary },
                    ]}
                  >
                    {preset.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={[styles.previewCard, getGlassStyle('card')]}>
            <View style={styles.previewHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                <Ionicons name="sparkles" size={16} color={accentTextColor} style={{ marginRight: 6 }} />
                <Text style={[styles.previewTitle, { color: colors.text }]}>Live Glass Surface</Text>
              </View>
              <Text style={[styles.previewBadgeText, { color: colors.textSecondary }]}>
                {themeStyle.toUpperCase().replace('_', ' ')}
              </Text>
            </View>
            <Text style={[styles.previewBody, { color: colors.textSecondary }]}>
              Text and audio controls dynamically adapt contrast and translucency at {Math.round(glassOpacity * 100)}% opacity.
            </Text>
          </View>
        </View>

        {/* Account & Library */}
        <Text style={[styles.groupHeader, { color: colors.textSecondary }]}>ACCOUNT & LIBRARY</Text>
        <View style={[styles.groupedCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {renderRow(
            'cloud-upload-outline',
            'Backup & Restore',
            `${favorites.length} favorites • ${playlists.length} playlists`,
            handleBackupSummary
          )}
          {renderRow(
            'star-outline',
            'JerryTunes Membership',
            'All-Access Preview',
            () => navigation.navigate('Subscription'),
            palette.brandPinkStart,
            true
          )}
        </View>

        {/* About & Support */}
        <Text style={[styles.groupHeader, { color: colors.textSecondary }]}>ABOUT & SUPPORT</Text>
        <View style={[styles.groupedCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
          {renderRow('share-social-outline', 'Share JerryTunes', undefined, handleShare)}
          {renderRow('heart-outline', 'Rate JerryTunes', undefined, handleRate)}
          {renderRow('mail-outline', 'Help & Feedback', undefined, handleFeedback, undefined, true)}
        </View>

        <Text style={[styles.version, { color: colors.textMuted }]}>JerryTunes v1.0.0 (Expo SDK 58)</Text>
      </ScrollView>

      {/* Modals & Action Sheets */}
      <ActionSheet
        visible={showStreamQualityModal}
        title="Select Streaming Quality"
        options={qualityOptions(setStreamingQuality)}
        onClose={() => setShowStreamQualityModal(false)}
      />

      <ActionSheet
        visible={showDownloadQualityModal}
        title="Select Download Audio Quality"
        options={qualityOptions(setDownloadQuality)}
        onClose={() => setShowDownloadQualityModal(false)}
      />

      <ActionSheet
        visible={showEqModal}
        title="Equalizer Sound Profile"
        options={eqOptions}
        onClose={() => setShowEqModal(false)}
      />

      <SleepTimerModal
        visible={showSleepTimerModal}
        onClose={() => setShowSleepTimerModal(false)}
      />

      <Modal
        visible={showPrefsModal}
        animationType="slide"
        onRequestClose={() => setShowPrefsModal(false)}
      >
        <OnboardingScreen
          isEditing
          onFinishEdit={() => setShowPrefsModal(false)}
        />
      </Modal>

      <Modal
        visible={showBackupModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowBackupModal(false)}
      >
        <TouchableWithoutFeedback onPress={() => setShowBackupModal(false)}>
          <View style={styles.modalBackdrop}>
            <TouchableWithoutFeedback>
              <View style={[styles.backupCard, { backgroundColor: colors.surface, borderColor: colors.border }]}>
                <Text style={[styles.backupTitle, { color: colors.text }]}>Backup & Restore</Text>
                <Text style={[styles.backupStats, { color: colors.textSecondary }]}>
                  Favorites: {favorites.length} • Playlists: {playlists.length} • Offline Files: {offlineTracks.length} • Albums: {downloadedAlbums.length}
                </Text>

                <TouchableOpacity onPress={handleExportBackup} style={styles.backupPrimaryWrap} activeOpacity={0.85}>
                  <BrandGradient style={styles.backupPrimaryBtn}>
                    <Ionicons name="share-outline" size={18} color="#FFFFFF" style={{ marginRight: 8 }} />
                    <Text style={styles.backupPrimaryText}>Export Library JSON</Text>
                  </BrandGradient>
                </TouchableOpacity>

                <TouchableOpacity
                  onPress={handlePickBackupFile}
                  style={[styles.backupSecondaryBtn, { backgroundColor: colors.surfaceElevated, borderColor: colors.border }]}
                  activeOpacity={0.8}
                >
                  <Ionicons name="folder-open-outline" size={18} color={accentTextColor} style={{ marginRight: 8 }} />
                  <Text style={[styles.backupSecondaryText, { color: colors.text }]}>Restore from JSON File</Text>
                </TouchableOpacity>

                <Text style={[styles.orLabel, { color: colors.textMuted }]}>OR PASTE JSON BACKUP</Text>
                <TextInput
                  style={[
                    styles.restoreInput,
                    { backgroundColor: colors.surfaceElevated, color: colors.text, borderColor: colors.border },
                  ]}
                  multiline
                  placeholder='{"favorites": [...], "playlists": [...]}'
                  placeholderTextColor={colors.textMuted}
                  value={restoreJsonText}
                  onChangeText={setRestoreJsonText}
                />

                <View style={styles.backupFooterRow}>
                  <TouchableOpacity
                    style={[styles.backupFootBtn, { backgroundColor: colors.surfaceElevated }]}
                    onPress={() => setShowBackupModal(false)}
                  >
                    <Text style={{ color: colors.textSecondary, fontWeight: '600' }}>Close</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.backupFootBtn, { overflow: 'hidden' }]}
                    onPress={handlePasteRestore}
                  >
                    <BrandGradient style={styles.backupFootFill}>
                      <Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Restore Pasted</Text>
                    </BrandGradient>
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableWithoutFeedback>
          </View>
        </TouchableWithoutFeedback>
      </Modal>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  navBackBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    borderWidth: 0.75,
    alignItems: 'center',
    justifyContent: 'center',
  },
  navTitle: {
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  groupHeader: {
    fontSize: 11.5,
    fontWeight: '800',
    letterSpacing: 0.9,
    marginHorizontal: 20,
    marginTop: 22,
    marginBottom: 8,
  },
  groupedCard: {
    marginHorizontal: 16,
    borderRadius: 22,
    borderWidth: 0.75,
    overflow: 'hidden',
  },
  cardPad: {
    padding: 16,
  },
  cardSectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 10,
  },
  colorSchemeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  colorSchemeWrap: {
    flex: 1,
    borderRadius: 14,
    overflow: 'hidden',
  },
  colorSchemePill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 10,
    borderRadius: 14,
  },
  colorSchemeText: {
    fontSize: 13,
    fontWeight: '600',
  },
  themeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  themeCard: {
    width: '48%',
    padding: 12,
    borderRadius: 16,
    borderWidth: 1.5,
  },
  themeCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  themeIconBox: {
    width: 34,
    height: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  themeCardTitle: {
    fontSize: 14,
    fontWeight: '700',
    marginBottom: 4,
  },
  themeCardSubtitle: {
    fontSize: 11,
    lineHeight: 15,
  },
  sliderHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sliderDesc: {
    fontSize: 12,
  },
  percentageBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  percentageText: {
    fontSize: 13,
    fontWeight: '700',
  },
  sliderBar: {
    width: '100%',
    height: 38,
  },
  presetRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 6,
    marginBottom: 14,
  },
  presetChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 6,
    marginHorizontal: 3,
    borderRadius: 10,
    borderWidth: 1,
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: '600',
  },
  previewCard: {
    borderRadius: 16,
    padding: 14,
    marginTop: 4,
  },
  previewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  previewTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  previewBadgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
  previewBody: {
    fontSize: 12,
    lineHeight: 17,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 13,
  },
  rowLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
  },
  rowIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },
  rowTitle: {
    fontWeight: '600',
  },
  rowSubtitle: {
    fontSize: 12,
    marginTop: 2,
    fontWeight: '600',
  },
  rowDesc: {
    fontSize: 11.5,
    marginTop: 2,
  },
  version: {
    textAlign: 'center',
    marginVertical: 28,
    fontSize: 12,
  },
  brandBannerCard: {
    marginHorizontal: 16,
    marginTop: 8,
    padding: 18,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'flex-start',
  },
  brandBannerSub: {
    fontSize: 12.5,
    marginTop: 10,
    fontWeight: '500',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.55)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  backupCard: {
    width: '100%',
    maxWidth: 380,
    borderRadius: 24,
    padding: 20,
    borderWidth: 0.75,
  },
  backupTitle: {
    fontSize: 19,
    fontWeight: '700',
    marginBottom: 6,
  },
  backupStats: {
    fontSize: 12,
    lineHeight: 17,
    marginBottom: 16,
  },
  backupPrimaryWrap: {
    borderRadius: 14,
    overflow: 'hidden',
    marginBottom: 10,
  },
  backupPrimaryBtn: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
  },
  backupPrimaryText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  backupSecondaryBtn: {
    height: 44,
    borderRadius: 14,
    borderWidth: 0.75,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  backupSecondaryText: {
    fontSize: 14,
    fontWeight: '600',
  },
  orLabel: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  restoreInput: {
    height: 76,
    borderRadius: 12,
    borderWidth: 0.75,
    padding: 10,
    fontSize: 12,
    textAlignVertical: 'top',
    marginBottom: 14,
  },
  backupFooterRow: {
    flexDirection: 'row',
    gap: 10,
  },
  backupFootBtn: {
    flex: 1,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backupFootFill: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
  },
});
