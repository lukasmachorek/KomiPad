import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { SeriesCoverCard } from '@/components/SeriesCoverCard';
import { ContentLanguageFilter } from '@/i18n';
import { pickAndImportLocalComics } from '@/services/archive/localImporter';
import { useLibraryStore } from '@/store/libraryStore';
import { useSettingsStore } from '@/store/settingsStore';
import { getTheme, RADII, SPACING } from '@/theme/tokens';

export default function LibraryScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { width } = useWindowDimensions();

  const themeMode = useSettingsStore((s) => s.themeMode);
  const theme = getTheme(themeMode);

  const series = useLibraryStore((s) => s.series);
  const continueReading = useLibraryStore((s) => s.continueReading);
  const loading = useLibraryStore((s) => s.loading);
  const refresh = useLibraryStore((s) => s.refresh);
  const deleteSeriesWithFiles = useLibraryStore((s) => s.deleteSeriesWithFiles);

  const [query, setQuery] = useState('');
  const [langFilter, setLangFilter] = useState<ContentLanguageFilter>('all');
  const [offlineOnly, setOfflineOnly] = useState(false);
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [importing, setImporting] = useState(false);

  useFocusEffect(
    useCallback(() => {
      void refresh();
    }, [refresh])
  );

  // Compute responsive cover width for iPad Pro 11" (sidebar 220pt when wide)
  const contentWidth = width >= 720 ? width - 220 : width;
  const horizontalPad = 24;
  const gap = 18;
  const columns = contentWidth >= 900 ? 5 : contentWidth >= 600 ? 4 : 2;
  const cardWidth = Math.floor(
    (contentWidth - horizontalPad * 2 - gap * (columns - 1)) / columns
  );

  const filteredSeries = useMemo(() => {
    const q = query.trim().toLowerCase();
    return series.filter((s) => {
      if (langFilter !== 'all' && s.language !== langFilter) return false;
      if (offlineOnly && s.downloadedCount === 0) return false;
      if (unreadOnly && s.issueCount > 0 && s.readCount >= s.issueCount) return false;
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        (s.publisher?.toLowerCase().includes(q) ?? false) ||
        (s.author?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [series, query, langFilter, offlineOnly, unreadOnly]);

  const handleImport = async () => {
    setImporting(true);
    try {
      const summary = await pickAndImportLocalComics();
      if (summary) {
        await refresh();
        if (summary.failedFiles.length > 0) {
          Alert.alert(
            t('library.importError'),
            `${summary.importedCount} OK, ${summary.failedFiles.length} failed:\n${summary.failedFiles
              .map((f) => `• ${f.name}: ${f.error}`)
              .join('\n')}`
          );
        } else if (summary.importedCount > 0) {
          Alert.alert(
            t('app.name'),
            t('library.importSuccess', { count: summary.importedCount })
          );
        }
      }
    } catch (err) {
      Alert.alert(t('library.importError'), err instanceof Error ? err.message : String(err));
    } finally {
      setImporting(false);
    }
  };

  const confirmDeleteSeries = (seriesId: string, title: string) => {
    Alert.alert(title, t('library.deleteSeriesConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          void deleteSeriesWithFiles(seriesId);
        },
      },
    ]);
  };

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: theme.bg }]}
      contentContainerStyle={styles.scrollContent}
      refreshControl={
        <RefreshControl refreshing={loading} onRefresh={() => void refresh()} tintColor={theme.accent} />
      }
    >
      {/* Header Row */}
      <View style={styles.headerRow}>
        <View>
          <Text style={[styles.pageTitle, { color: theme.text }]}>{t('library.title')}</Text>
          <Text style={[styles.pageSubtitle, { color: theme.textSecondary }]}>
            {series.length} {t('library.allSeries').toLowerCase()}
          </Text>
        </View>

        <Pressable
          onPress={() => void handleImport()}
          disabled={importing}
          style={({ pressed }) => [
            styles.importBtn,
            { backgroundColor: theme.accent, opacity: pressed || importing ? 0.85 : 1 },
          ]}
        >
          {importing ? (
            <ActivityIndicator size="small" color="#FFFFFF" />
          ) : (
            <Ionicons name="folder-open-outline" size={18} color="#FFFFFF" />
          )}
          <Text style={styles.importBtnText}>
            {importing ? t('library.importing') : t('library.importFiles')}
          </Text>
        </Pressable>
      </View>

      {/* Search & Filters */}
      <View style={styles.controlsRow}>
        <View
          style={[
            styles.searchBox,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Ionicons name="search" size={18} color={theme.textMuted} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t('library.searchPlaceholder')}
            placeholderTextColor={theme.textMuted}
            style={[styles.searchInput, { color: theme.text }]}
            clearButtonMode="while-editing"
          />
        </View>

        <View style={styles.chipRow}>
          {(['all', 'en', 'cs'] as const).map((code) => {
            const active = langFilter === code;
            return (
              <Pressable
                key={code}
                onPress={() => setLangFilter(code)}
                style={[
                  styles.chip,
                  {
                    backgroundColor: active ? theme.accent : theme.surface,
                    borderColor: active ? theme.accent : theme.border,
                  },
                ]}
              >
                <Text style={[styles.chipText, { color: active ? '#FFF' : theme.textSecondary }]}>
                  {code === 'all' ? t('common.all') : code.toUpperCase()}
                </Text>
              </Pressable>
            );
          })}

          <Pressable
            onPress={() => setOfflineOnly((v) => !v)}
            style={[
              styles.chip,
              {
                backgroundColor: offlineOnly ? theme.accentSoft : theme.surface,
                borderColor: offlineOnly ? theme.accent : theme.border,
              },
            ]}
          >
            <Ionicons
              name="checkmark-circle-outline"
              size={14}
              color={offlineOnly ? theme.accent : theme.textSecondary}
            />
            <Text
              style={[
                styles.chipText,
                { color: offlineOnly ? theme.accent : theme.textSecondary },
              ]}
            >
              {t('library.filterOffline')}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setUnreadOnly((v) => !v)}
            style={[
              styles.chip,
              {
                backgroundColor: unreadOnly ? theme.accentSoft : theme.surface,
                borderColor: unreadOnly ? theme.accent : theme.border,
              },
            ]}
          >
            <Text
              style={[
                styles.chipText,
                { color: unreadOnly ? theme.accent : theme.textSecondary },
              ]}
            >
              {t('library.filterUnread')}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Continue Reading Shelf */}
      {continueReading.length > 0 && (
        <View style={styles.section}>
          <Text style={[styles.sectionTitle, { color: theme.text }]}>
            {t('library.continueReading')}
          </Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.horizontalShelf}
          >
            {continueReading.map((issue) => {
              const progress =
                issue.pageCount > 0 ? (issue.currentPage + 1) / issue.pageCount : 0;
              return (
                <SeriesCoverCard
                  key={issue.id}
                  title={issue.title}
                  subtitle={`${issue.seriesTitle} • ${t('series.pageProgress', {
                    current: issue.currentPage + 1,
                    total: Math.max(1, issue.pageCount),
                  })}`}
                  coverUri={issue.coverPath}
                  language={issue.seriesLanguage}
                  isOffline={issue.downloadStatus === 'downloaded'}
                  progress={progress}
                  width={148}
                  theme={theme}
                  onPress={() =>
                    router.push({
                      pathname: '/reader/[issueId]',
                      params: { issueId: issue.id },
                    })
                  }
                />
              );
            })}
          </ScrollView>
        </View>
      )}

      {/* Series Grid */}
      <View style={styles.section}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>{t('library.allSeries')}</Text>

        {filteredSeries.length === 0 ? (
          <View
            style={[
              styles.emptyCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Ionicons name="library-outline" size={44} color={theme.textMuted} />
            <Text style={[styles.emptyTitle, { color: theme.text }]}>{t('library.emptyTitle')}</Text>
            <Text style={[styles.emptySub, { color: theme.textSecondary }]}>
              {t('library.emptySubtitle')}
            </Text>
            <View style={styles.emptyActions}>
              <Pressable
                onPress={() => void handleImport()}
                style={[styles.primaryCta, { backgroundColor: theme.accent }]}
              >
                <Ionicons name="folder-open-outline" size={18} color="#FFF" />
                <Text style={styles.primaryCtaText}>{t('library.importFiles')}</Text>
              </Pressable>
              <Pressable
                onPress={() => router.replace('/discover')}
                style={[
                  styles.secondaryCta,
                  { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
                ]}
              >
                <Ionicons name="compass-outline" size={18} color={theme.text} />
                <Text style={[styles.secondaryCtaText, { color: theme.text }]}>
                  {t('nav.discover')}
                </Text>
              </Pressable>
            </View>
          </View>
        ) : (
          <View style={[styles.grid, { gap }]}>
            {filteredSeries.map((item) => {
              const progress = item.issueCount > 0 ? item.readCount / item.issueCount : 0;
              return (
                <SeriesCoverCard
                  key={item.id}
                  title={item.title}
                  subtitle={
                    item.publisher
                      ? `${item.publisher} • ${item.downloadedCount}/${item.issueCount}`
                      : `${item.downloadedCount}/${item.issueCount} ${t('common.issues')}`
                  }
                  coverUri={item.coverPath}
                  language={item.language}
                  badgeText={`${item.issueCount}`}
                  isOffline={item.downloadedCount > 0}
                  progress={progress}
                  width={cardWidth}
                  theme={theme}
                  onPress={() =>
                    router.push({
                      pathname: '/series/[seriesId]',
                      params: { seriesId: item.id },
                    })
                  }
                  onLongPress={() => confirmDeleteSeries(item.id, item.title)}
                />
              );
            })}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 24,
    paddingTop: 18,
    paddingBottom: 48,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 18,
  },
  pageTitle: {
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
  },
  pageSubtitle: {
    fontSize: 13,
    marginTop: 2,
  },
  importBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 11,
    borderRadius: RADII.pill,
  },
  importBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  controlsRow: {
    gap: 12,
    marginBottom: 24,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 14,
    height: 44,
  },
  searchInput: {
    flex: 1,
    fontSize: 15,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  chipText: {
    fontSize: 13,
    fontWeight: '600',
  },
  section: {
    marginBottom: 26,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '700',
    marginBottom: 14,
  },
  horizontalShelf: {
    gap: 16,
    paddingRight: 16,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  emptyCard: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: SPACING.xl,
    alignItems: 'center',
    gap: 10,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '700',
    textAlign: 'center',
  },
  emptySub: {
    fontSize: 14,
    textAlign: 'center',
    maxWidth: 460,
    lineHeight: 20,
  },
  emptyActions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    marginTop: 10,
  },
  primaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: RADII.pill,
  },
  primaryCtaText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  secondaryCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  secondaryCtaText: {
    fontSize: 14,
    fontWeight: '700',
  },
});
