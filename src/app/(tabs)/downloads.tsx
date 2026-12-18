import React, { useCallback, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { listDownloadedIssues } from '@/db/repositories';
import { useDownloadManager } from '@/services/downloadManager';
import { calculateDirectorySize, formatBytes, getRootDir } from '@/services/storage/paths';
import { useSettingsStore } from '@/store/settingsStore';
import { getTheme, RADII } from '@/theme/tokens';
import { Issue } from '@/types/models';

export default function DownloadsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const themeMode = useSettingsStore((s) => s.themeMode);
  const theme = getTheme(themeMode);

  const tasks = useDownloadManager((s) => s.tasks);
  const paused = useDownloadManager((s) => s.paused);
  const pauseQueue = useDownloadManager((s) => s.pauseQueue);
  const resumeQueue = useDownloadManager((s) => s.resumeQueue);
  const cancelTask = useDownloadManager((s) => s.cancelTask);
  const retryTask = useDownloadManager((s) => s.retryTask);
  const clearCompleted = useDownloadManager((s) => s.clearCompleted);

  const [storageBytes, setStorageBytes] = useState(0);
  const [downloadedIssues, setDownloadedIssues] = useState<(Issue & { seriesTitle: string })[]>([]);

  const loadStorageInfo = useCallback(async () => {
    try {
      setStorageBytes(calculateDirectorySize(getRootDir()));
    } catch {
      setStorageBytes(0);
    }
    const list = await listDownloadedIssues();
    setDownloadedIssues(list);
  }, []);

  useFocusEffect(
    useCallback(() => {
      void loadStorageInfo();
    }, [loadStorageInfo])
  );

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: theme.bg }]}
      contentContainerStyle={styles.content}
    >
      <Text style={[styles.title, { color: theme.text }]}>{t('downloads.title')}</Text>

      {/* Storage Overview */}
      <View
        style={[
          styles.storageCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={styles.storageRow}>
          <Ionicons name="hardware-chip-outline" size={26} color={theme.accent} />
          <View style={{ flex: 1 }}>
            <Text style={[styles.storageLabel, { color: theme.textSecondary }]}>
              {t('downloads.storageUsed')}
            </Text>
            <Text style={[styles.storageValue, { color: theme.text }]}>
              {formatBytes(storageBytes)}
            </Text>
          </View>
          <Text style={{ color: theme.textMuted, fontWeight: '600' }}>
            {downloadedIssues.length} {t('common.offline')}
          </Text>
        </View>
      </View>

      {/* Active Queue */}
      <View style={styles.sectionHeader}>
        <Text style={[styles.sectionTitle, { color: theme.text }]}>
          {t('downloads.activeQueue')} ({tasks.length})
        </Text>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          <Pressable
            onPress={() => (paused ? resumeQueue() : pauseQueue())}
            style={[styles.smallBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <Ionicons name={paused ? 'play' : 'pause'} size={14} color={theme.text} />
            <Text style={{ color: theme.text, fontSize: 12, fontWeight: '700' }}>
              {paused ? t('downloads.resumeAll') : t('downloads.pauseAll')}
            </Text>
          </Pressable>
          <Pressable
            onPress={clearCompleted}
            style={[styles.smallBtn, { backgroundColor: theme.surface, borderColor: theme.border }]}
          >
            <Text style={{ color: theme.textSecondary, fontSize: 12, fontWeight: '700' }}>
              {t('downloads.clearFinished')}
            </Text>
          </Pressable>
        </View>
      </View>

      {tasks.length === 0 ? (
        <View
          style={[styles.emptyCard, { backgroundColor: theme.surface, borderColor: theme.border }]}
        >
          <Text style={{ color: theme.textMuted }}>{t('downloads.emptyQueue')}</Text>
        </View>
      ) : (
        <View style={{ gap: 10, marginBottom: 24 }}>
          {tasks.map((task) => (
            <View
              key={task.id}
              style={[
                styles.taskCard,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View style={styles.taskTop}>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.taskTitle, { color: theme.text }]} numberOfLines={1}>
                    {task.issue.title}
                  </Text>
                  <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
                    {task.series.title} • {t(`common.${task.status}`)}
                  </Text>
                </View>

                {task.status === 'failed' && (
                  <Pressable onPress={() => retryTask(task.id)} style={styles.iconBtn}>
                    <Ionicons name="refresh" size={18} color={theme.accent} />
                  </Pressable>
                )}
                <Pressable onPress={() => cancelTask(task.id)} style={styles.iconBtn}>
                  <Ionicons name="close" size={18} color={theme.textMuted} />
                </Pressable>
              </View>

              <View style={[styles.progressTrack, { backgroundColor: theme.surfaceHighlight }]}>
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${Math.round(task.progress * 100)}%`,
                      backgroundColor:
                        task.status === 'failed'
                          ? theme.danger
                          : task.status === 'downloaded'
                            ? theme.success
                            : theme.accent,
                    },
                  ]}
                />
              </View>

              {task.error ? (
                <Text style={{ color: theme.danger, fontSize: 12, marginTop: 4 }}>
                  {task.error}
                </Text>
              ) : null}
            </View>
          ))}
        </View>
      )}

      {/* Offline Ready List */}
      <Text style={[styles.sectionTitle, { color: theme.text, marginBottom: 12 }]}>
        {t('downloads.completedDownloads')}
      </Text>
      <View style={{ gap: 10 }}>
        {downloadedIssues.map((iss) => (
          <Pressable
            key={iss.id}
            onPress={() =>
              router.push({ pathname: '/reader/[issueId]', params: { issueId: iss.id } })
            }
            style={[
              styles.taskCard,
              {
                backgroundColor: theme.surface,
                borderColor: theme.border,
                flexDirection: 'row',
                alignItems: 'center',
              },
            ]}
          >
            <View style={{ flex: 1 }}>
              <Text style={[styles.taskTitle, { color: theme.text }]} numberOfLines={1}>
                {iss.title}
              </Text>
              <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
                {iss.seriesTitle} • {iss.pageCount} {t('common.pages')} •{' '}
                {formatBytes(iss.fileSizeBytes)}
              </Text>
            </View>
            <Ionicons name="play-circle" size={26} color={theme.accent} />
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 24, paddingBottom: 48 },
  title: { fontSize: 28, fontWeight: '800', letterSpacing: -0.5, marginBottom: 18 },
  storageCard: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: 18,
    marginBottom: 24,
  },
  storageRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  storageLabel: { fontSize: 13, fontWeight: '600' },
  storageValue: { fontSize: 24, fontWeight: '800', marginTop: 2 },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  sectionTitle: { fontSize: 18, fontWeight: '700' },
  smallBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  emptyCard: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 24,
    alignItems: 'center',
    marginBottom: 24,
  },
  taskCard: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 14,
    gap: 8,
  },
  taskTop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  taskTitle: { fontSize: 15, fontWeight: '700' },
  iconBtn: { padding: 4 },
  progressTrack: { height: 6, borderRadius: 99, overflow: 'hidden' },
  progressFill: { height: '100%' },
});
