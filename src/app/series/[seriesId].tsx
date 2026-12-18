import React, { useCallback, useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Image as ExpoImage } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import {
  clearIssueLocalFilesRecord,
  getSeriesById,
  listIssuesBySeries,
  markSeriesAllRead,
  updateSeriesReadingDirection,
} from '@/db/repositories';
import { deleteIssueLocalData, formatBytes } from '@/services/storage/paths';
import { useLibraryStore } from '@/store/libraryStore';
import { useSettingsStore } from '@/store/settingsStore';
import { getTheme, RADII } from '@/theme/tokens';
import { Issue, ReadingDirection, SeriesWithStats } from '@/types/models';

export default function SeriesDetailScreen() {
  const { seriesId } = useLocalSearchParams<{ seriesId: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { t } = useTranslation();

  const themeMode = useSettingsStore((s) => s.themeMode);
  const theme = getTheme(themeMode);
  const deleteSeriesWithFiles = useLibraryStore((s) => s.deleteSeriesWithFiles);

  const [series, setSeries] = useState<SeriesWithStats | null>(null);
  const [issues, setIssues] = useState<Issue[]>([]);

  const loadData = useCallback(async () => {
    if (!seriesId) return;
    const [ser, iss] = await Promise.all([
      getSeriesById(seriesId),
      listIssuesBySeries(seriesId),
    ]);
    setSeries(ser);
    setIssues(iss);
  }, [seriesId]);

  useFocusEffect(
    useCallback(() => {
      void loadData();
    }, [loadData])
  );

  const handleDirectionChange = async (dir: ReadingDirection) => {
    if (!series) return;
    await updateSeriesReadingDirection(series.id, dir);
    setSeries({ ...series, readingDirection: dir });
  };

  const handleMarkAllRead = async () => {
    if (!series) return;
    await markSeriesAllRead(series.id);
    await loadData();
  };

  const handleFreeSpace = () => {
    if (!series) return;
    Alert.alert(series.title, t('series.deleteLocalPages'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.confirm'),
        style: 'destructive',
        onPress: () => {
          void (async () => {
            for (const iss of issues) {
              deleteIssueLocalData(iss.id);
              await clearIssueLocalFilesRecord(iss.id);
            }
            await loadData();
          })();
        },
      },
    ]);
  };

  const handleDeleteSeries = () => {
    if (!series) return;
    Alert.alert(series.title, t('library.deleteSeriesConfirm'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('common.delete'),
        style: 'destructive',
        onPress: () => {
          void deleteSeriesWithFiles(series.id).then(() => router.back());
        },
      },
    ]);
  };

  if (!series) {
    return (
      <View style={[styles.screen, { backgroundColor: theme.bg, paddingTop: insets.top + 20 }]}>
        <Pressable onPress={() => router.back()} style={styles.backBtn}>
          <Ionicons name="arrow-back" size={22} color={theme.text} />
        </Pressable>
      </View>
    );
  }

  const nextToRead =
    issues.find((i) => i.downloadStatus === 'downloaded' && !i.isRead) ??
    issues.find((i) => i.downloadStatus === 'downloaded') ??
    null;

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: theme.bg }]}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + 16, paddingBottom: insets.bottom + 48 },
      ]}
    >
      {/* Top Bar */}
      <View style={styles.topNav}>
        <Pressable
          onPress={() => router.back()}
          style={[styles.backBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <Ionicons name="arrow-back" size={20} color={theme.text} />
          <Text style={{ color: theme.text, fontWeight: '700' }}>{t('nav.library')}</Text>
        </Pressable>

        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable
            onPress={() => void handleMarkAllRead()}
            style={[styles.actionPill, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <Ionicons name="checkmark-done" size={16} color={theme.text} />
            <Text style={{ color: theme.text, fontSize: 13, fontWeight: '600' }}>
              {t('series.markAllRead')}
            </Text>
          </Pressable>
          <Pressable
            onPress={handleFreeSpace}
            style={[styles.actionPill, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <Ionicons name="cloud-offline-outline" size={16} color={theme.warning} />
          </Pressable>
          <Pressable
            onPress={handleDeleteSeries}
            style={[styles.actionPill, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <Ionicons name="trash-outline" size={16} color={theme.danger} />
          </Pressable>
        </View>
      </View>

      {/* Hero Section */}
      <View
        style={[
          styles.heroCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View
          style={[
            styles.heroCover,
            { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
          ]}
        >
          {series.coverPath ? (
            <ExpoImage
              source={{ uri: series.coverPath }}
              style={StyleSheet.absoluteFill}
              contentFit="cover"
            />
          ) : (
            <Ionicons name="book-outline" size={44} color={theme.textMuted} />
          )}
        </View>

        <View style={styles.heroInfo}>
          <View style={styles.pillRow}>
            <View style={[styles.metaPill, { backgroundColor: theme.accentSoft }]}>
              <Text style={{ color: theme.accent, fontWeight: '800', fontSize: 12 }}>
                {series.language.toUpperCase()}
              </Text>
            </View>
            {series.publisher ? (
              <View style={[styles.metaPill, { backgroundColor: theme.surfaceElevated }]}>
                <Text style={{ color: theme.textSecondary, fontWeight: '600', fontSize: 12 }}>
                  {series.publisher}
                </Text>
              </View>
            ) : null}
            <View style={[styles.metaPill, { backgroundColor: theme.surfaceElevated }]}>
              <Text style={{ color: theme.textSecondary, fontWeight: '600', fontSize: 12 }}>
                {formatBytes(series.totalSizeBytes)}
              </Text>
            </View>
          </View>

          <Text style={[styles.seriesTitle, { color: theme.text }]}>{series.title}</Text>
          {series.author ? (
            <Text style={{ color: theme.textSecondary, fontSize: 14, fontWeight: '600' }}>
              {series.author}
            </Text>
          ) : null}
          {series.description ? (
            <Text style={[styles.desc, { color: theme.textSecondary }]} numberOfLines={5}>
              {series.description}
            </Text>
          ) : null}

          {/* Reading Direction Picker */}
          <View style={{ marginTop: 8, gap: 6 }}>
            <Text style={{ color: theme.textMuted, fontSize: 12, fontWeight: '700' }}>
              {t('series.readingDirection')}
            </Text>
            <View style={styles.dirRow}>
              {(
                [
                  { id: 'ltr', label: t('series.dirLTR') },
                  { id: 'rtl', label: t('series.dirRTL') },
                  { id: 'vertical', label: t('series.dirVertical') },
                ] as const
              ).map((opt) => {
                const active = series.readingDirection === opt.id;
                return (
                  <Pressable
                    key={opt.id}
                    onPress={() => void handleDirectionChange(opt.id)}
                    style={[
                      styles.dirBtn,
                      {
                        backgroundColor: active ? theme.accentSoft : theme.surfaceElevated,
                        borderColor: active ? theme.accent : theme.border,
                      },
                    ]}
                  >
                    <Text
                      style={{
                        color: active ? theme.accent : theme.textSecondary,
                        fontSize: 12,
                        fontWeight: '700',
                      }}
                    >
                      {opt.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          {nextToRead && (
            <Pressable
              onPress={() =>
                router.push({
                  pathname: '/reader/[issueId]',
                  params: { issueId: nextToRead.id },
                })
              }
              style={[styles.readCta, { backgroundColor: theme.accent }]}
            >
              <Ionicons name="book" size={18} color="#FFF" />
              <Text style={styles.readCtaText}>
                {nextToRead.currentPage > 0 ? t('common.continue') : t('common.read')} —{' '}
                {nextToRead.title}
              </Text>
            </Pressable>
          )}
        </View>
      </View>

      {/* Issues List */}
      <Text style={[styles.sectionTitle, { color: theme.text }]}>
        {t('series.issueList')} ({issues.length})
      </Text>

      <View style={{ gap: 10 }}>
        {issues.map((issue) => {
          const isOffline = issue.downloadStatus === 'downloaded';
          const progress = issue.pageCount > 0 ? (issue.currentPage + 1) / issue.pageCount : 0;

          return (
            <Pressable
              key={issue.id}
              disabled={!isOffline}
              onPress={() =>
                router.push({
                  pathname: '/reader/[issueId]',
                  params: { issueId: issue.id },
                })
              }
              style={[
                styles.issueCard,
                {
                  backgroundColor: theme.surface,
                  borderColor: theme.border,
                  opacity: isOffline ? 1 : 0.65,
                },
              ]}
            >
              <View
                style={[styles.issueThumb, { backgroundColor: theme.surfaceElevated }]}
              >
                {issue.coverPath ? (
                  <ExpoImage
                    source={{ uri: issue.coverPath }}
                    style={StyleSheet.absoluteFill}
                    contentFit="cover"
                  />
                ) : (
                  <Ionicons name="document-outline" size={22} color={theme.textMuted} />
                )}
              </View>

              <View style={{ flex: 1, gap: 4 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={[styles.issueTitle, { color: theme.text }]} numberOfLines={1}>
                    {issue.title}
                  </Text>
                  {issue.isRead && (
                    <Ionicons name="checkmark-circle" size={16} color={theme.success} />
                  )}
                </View>

                <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
                  {issue.fileFormat.toUpperCase()} •{' '}
                  {issue.pageCount > 0
                    ? t('series.pageProgress', {
                        current: issue.currentPage + 1,
                        total: issue.pageCount,
                      })
                    : t('series.unread')}{' '}
                  • {formatBytes(issue.fileSizeBytes)}
                </Text>

                {issue.pageCount > 0 && issue.currentPage > 0 && (
                  <View style={[styles.progressTrack, { backgroundColor: theme.surfaceHighlight }]}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${Math.min(100, progress * 100)}%`,
                          backgroundColor: issue.isRead ? theme.success : theme.accent,
                        },
                      ]}
                    />
                  </View>
                )}
              </View>

              <View
                style={[
                  styles.openBadge,
                  { backgroundColor: isOffline ? theme.accent : theme.surfaceElevated },
                ]}
              >
                <Text style={{ color: isOffline ? '#FFF' : theme.textMuted, fontWeight: '700', fontSize: 13 }}>
                  {isOffline
                    ? issue.currentPage > 0
                      ? t('common.continue')
                      : t('common.read')
                    : t(`common.${issue.downloadStatus}`)}
                </Text>
              </View>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { paddingHorizontal: 28 },
  topNav: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  backBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  actionPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  heroCard: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 24,
    borderWidth: 1,
    borderRadius: RADII.xl,
    padding: 22,
    marginBottom: 28,
  },
  heroCover: {
    width: 190,
    height: 285,
    borderRadius: RADII.md,
    borderWidth: 1,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroInfo: {
    flex: 1,
    minWidth: 260,
    gap: 8,
  },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  metaPill: { paddingHorizontal: 10, paddingVertical: 4, borderRadius: RADII.pill },
  seriesTitle: { fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  desc: { fontSize: 14, lineHeight: 20 },
  dirRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  dirBtn: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  readCta: {
    marginTop: 12,
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 20,
    paddingVertical: 12,
    borderRadius: RADII.pill,
  },
  readCtaText: { color: '#FFF', fontSize: 15, fontWeight: '800' },
  sectionTitle: { fontSize: 19, fontWeight: '800', marginBottom: 14 },
  issueCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 12,
  },
  issueThumb: {
    width: 48,
    height: 72,
    borderRadius: 6,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  issueTitle: { fontSize: 15, fontWeight: '700', flexShrink: 1 },
  progressTrack: { height: 4, borderRadius: 99, overflow: 'hidden', marginTop: 4 },
  progressFill: { height: '100%' },
  openBadge: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADII.pill,
  },
});
