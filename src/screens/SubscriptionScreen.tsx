import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity, ScrollView } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BrandGradient } from '../components/BrandGradient';
import { JerryTunesLogo } from '../components/JerryTunesLogo';

export const SubscriptionScreen = ({ navigation }: any) => {
  const { colors, palette, typography, isDark } = useTheme();
  const insets = useSafeAreaInsets();

  const features = [
    'Ad-free listening across all tracks',
    'High quality streaming (up to 320 kbps)',
    'Offline MP3 & MP4 downloads',
    'Background playback & lock-screen controls',
    'Synced lyrics & listening insights',
  ];

  return (
    <ScrollView
      style={[styles.container, { backgroundColor: colors.background, paddingTop: insets.top }]}
      contentContainerStyle={{ paddingBottom: insets.bottom + 40 }}
    >
      <View style={styles.headerRow}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.closeBtn}>
          <Ionicons name="close" size={26} color={colors.text} />
        </TouchableOpacity>
      </View>

      <View style={styles.hero}>
        <JerryTunesLogo size="lg" isDark={isDark} />
        <Text style={[styles.title, { color: colors.text, fontSize: typography.sizes.xl }]}>
          All-Access Preview
        </Text>
        <Text style={[styles.subtitle, { color: colors.textSecondary }]}>
          Every core JerryTunes feature is currently unlocked in this release.
        </Text>
      </View>

      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.primaryBorder }]}>
        {features.map((feature, idx) => (
          <View key={idx} style={styles.featureRow}>
            <Ionicons name="checkmark-circle" size={22} color={palette.brandElectricViolet} />
            <Text style={[styles.featureText, { color: colors.text }]}>{feature}</Text>
          </View>
        ))}
      </View>

      <View style={styles.ctaContainer}>
        <TouchableOpacity onPress={() => navigation.goBack()} activeOpacity={0.85} style={styles.ctaWrap}>
          <BrandGradient style={styles.ctaBtn}>
            <Text style={styles.ctaText}>Continue Listening</Text>
          </BrandGradient>
        </TouchableOpacity>
      </View>
    </ScrollView>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: 16,
    paddingTop: 8,
  },
  closeBtn: {
    padding: 8,
  },
  hero: {
    paddingHorizontal: 24,
    paddingVertical: 20,
    alignItems: 'center',
  },
  title: {
    fontWeight: '800',
    marginTop: 14,
    marginBottom: 8,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 14,
    lineHeight: 20,
    textAlign: 'center',
  },
  card: {
    marginHorizontal: 20,
    borderRadius: 18,
    borderWidth: 1,
    padding: 20,
  },
  featureRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
  },
  featureText: {
    fontSize: 15,
    marginLeft: 14,
    fontWeight: '500',
    flex: 1,
  },
  ctaContainer: {
    paddingHorizontal: 20,
    marginTop: 28,
  },
  ctaWrap: {
    borderRadius: 24,
    overflow: 'hidden',
  },
  ctaBtn: {
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ctaText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
