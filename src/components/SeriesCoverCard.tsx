import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Image as ExpoImage } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { RADII, ThemePalette } from '@/theme/tokens';
import { ComicLanguage } from '@/types/models';

interface SeriesCoverCardProps {
  title: string;
  subtitle?: string | null;
  coverUri?: string | null;
  language: ComicLanguage;
  badgeText?: string | null;
  isOffline?: boolean;
  progress?: number; // 0..1
  width: number;
  theme: ThemePalette;
  onPress: () => void;
  onLongPress?: () => void;
}

export const SeriesCoverCard = React.memo(function SeriesCoverCard({
  title,
  subtitle,
  coverUri,
  language,
  badgeText,
  isOffline,
  progress = 0,
  width,
  theme,
  onPress,
  onLongPress,
}: SeriesCoverCardProps) {
  const coverHeight = Math.round(width * 1.5); // Exact 2:3 Western comic aspect ratio

  return (
    <Pressable
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [
        styles.card,
        { width, opacity: pressed ? 0.88 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] },
      ]}
    >
      <View
        style={[
          styles.coverFrame,
          {
            width,
            height: coverHeight,
            backgroundColor: theme.surfaceElevated,
            borderColor: theme.border,
          },
        ]}
      >
        {coverUri ? (
          <ExpoImage
            source={{ uri: coverUri }}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            cachePolicy="memory-disk"
            transition={150}
          />
        ) : (
          <View style={styles.placeholder}>
            <Ionicons name="book-outline" size={34} color={theme.textMuted} />
            <Text style={[styles.placeholderTitle, { color: theme.textMuted }]} numberOfLines={3}>
              {title}
            </Text>
          </View>
        )}

        {/* Top pills */}
        <View style={styles.topRow}>
          <View style={styles.langPill}>
            <Text style={styles.langText}>{language.toUpperCase()}</Text>
          </View>
          {isOffline && (
            <View style={styles.offlinePill}>
              <Ionicons name="checkmark-circle" size={12} color="#22C55E" />
            </View>
          )}
        </View>

        {/* Bottom-right issue count badge */}
        {badgeText ? (
          <View style={[styles.countBadge, { backgroundColor: theme.accent }]}>
            <Text style={styles.countText}>{badgeText}</Text>
          </View>
        ) : null}

        {/* Reading progress bar */}
        {progress > 0 && (
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                {
                  width: `${Math.min(100, Math.max(4, progress * 100))}%`,
                  backgroundColor: theme.accent,
                },
              ]}
            />
          </View>
        )}
      </View>

      <Text style={[styles.title, { color: theme.text }]} numberOfLines={2}>
        {title}
      </Text>
      {subtitle ? (
        <Text style={[styles.subtitle, { color: theme.textSecondary }]} numberOfLines={1}>
          {subtitle}
        </Text>
      ) : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    marginBottom: 18,
  },
  coverFrame: {
    borderRadius: RADII.md,
    borderWidth: 1,
    overflow: 'hidden',
    position: 'relative',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.28,
    shadowRadius: 12,
    elevation: 5,
  },
  placeholder: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 12,
    gap: 8,
  },
  placeholderTitle: {
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  topRow: {
    position: 'absolute',
    top: 8,
    left: 8,
    right: 8,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  langPill: {
    backgroundColor: 'rgba(11, 12, 16, 0.82)',
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
  },
  langText: {
    color: '#F5F6FA',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },
  offlinePill: {
    backgroundColor: 'rgba(11, 12, 16, 0.82)',
    padding: 4,
    borderRadius: 99,
  },
  countBadge: {
    position: 'absolute',
    bottom: 10,
    right: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 99,
  },
  countText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  progressTrack: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 4,
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  progressFill: {
    height: '100%',
  },
  title: {
    marginTop: 8,
    fontSize: 14,
    fontWeight: '700',
    lineHeight: 18,
  },
  subtitle: {
    marginTop: 2,
    fontSize: 12,
  },
});
