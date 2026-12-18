import React, { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { getReadingStatsSummary } from '@/db/repositories';
import { useSettingsStore } from '@/store/settingsStore';
import { getTheme, RADII } from '@/theme/tokens';
import { ReadingStatsSummary } from '@/types/models';

export default function StatsScreen() {
  const { t } = useTranslation();
  const themeMode = useSettingsStore((s) => s.themeMode);
  const theme = getTheme(themeMode);

  const [stats, setStats] = useState<ReadingStatsSummary | null>(null);

  useFocusEffect(
    useCallback(() => {
      void getReadingStatsSummary().then(setStats);
    }, [])
  );

  const formatDuration = (sec: number) => {
    const mins = Math.floor(sec / 60);
    if (mins < 60) return `${mins} ${t('stats.minutes')}`;
    const hrs = Math.floor(mins / 60);
    const rem = mins % 60;
    return `${hrs} ${t('stats.hours')} ${rem} ${t('stats.minutes')}`;
  };

  const enPages = stats?.byLanguage.en.pagesRead ?? 0;
  const csPages = stats?.byLanguage.cs.pagesRead ?? 0;
  const totalLangPages = Math.max(1, enPages + csPages);

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: theme.bg }]}
      contentContainerStyle={styles.content}
    >
      <Text style={[styles.title, { color: theme.text }]}>{t('stats.title')}</Text>

      {/* KPI Grid */}
      <View style={styles.kpiGrid}>
        {[
          {
            icon: 'time-outline' as const,
            label: t('stats.totalTime'),
            value: formatDuration(stats?.totalDurationSeconds ?? 0),
          },
          {
            icon: 'documents-outline' as const,
            label: t('stats.pagesRead'),
            value: String(stats?.totalPagesRead ?? 0),
          },
          {
            icon: 'checkmark-done-outline' as const,
            label: t('stats.issuesFinished'),
            value: String(stats?.issuesCompleted ?? 0),
          },
          {
            icon: 'flame-outline' as const,
            label: t('stats.streak'),
            value: `${stats?.currentStreakDays ?? 0} ${t('stats.days')}`,
          },
        ].map((card) => (
          <View
            key={card.label}
            style={[
              styles.kpiCard,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <Ionicons name={card.icon} size={22} color={theme.accent} />
            <Text style={[styles.kpiValue, { color: theme.text }]}>{card.value}</Text>
            <Text style={[styles.kpiLabel, { color: theme.textSecondary }]}>{card.label}</Text>
          </View>
        ))}
      </View>

      {/* Language Breakdown */}
      <View
        style={[
          styles.sectionCard,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <Text style={[styles.sectionTitle, { color: theme.text }]}>{t('stats.byLanguage')}</Text>
        {[
          { label: t('common.english'), pages: enPages, color: theme.accent },
          { label: t('common.czech'), pages: csPages, color: '#38BDF8' },
        ].map((row) => (
          <View key={row.label} style={{ gap: 6, marginTop: 12 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              <Text style={{ color: theme.text, fontWeight: '600' }}>{row.label}</Text>
              <Text style={{ color: theme.textSecondary }}>
                {row.pages} {t('common.pages')}
              </Text>
            </View>
            <View style={[styles.barTrack, { backgroundColor: theme.surfaceHighlight }]}>
              <View
                style={[
                  styles.barFill,
                  {
                    width: `${Math.round((row.pages / totalLangPages) * 100)}%`,
                    backgroundColor: row.color,
                  },
                ]}
              />
            </View>
          </View>
        ))}
      </View>

      {/* Recent Sessions */}
      <Text style={[styles.sectionTitle, { color: theme.text, marginBottom: 12 }]}>
        {t('stats.recentSessions')}
      </Text>
      {!stats || stats.recentSessions.length === 0 ? (
        <View
          style={[
            styles.sectionCard,
            { backgroundColor: theme.surface, borderColor: theme.border, alignItems: 'center' },
          ]}
        >
          <Text style={{ color: theme.textMuted }}>{t('stats.noSessions')}</Text>
        </View>
      ) : (
        <View style={{ gap: 10 }}>
          {stats.recentSessions.map((ses) => (
            <View
              key={ses.id}
              style={[
                styles.sessionRow,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <View style={{ flex: 1 }}>
                <Text style={{ color: theme.text, fontWeight: '700' }}>{ses.issueTitle}</Text>
                <Text style={{ color: theme.textSecondary, fontSize: 12 }}>
                  {ses.seriesTitle} • {ses.language.toUpperCase()}
                </Text>
              </View>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={{ color: theme.text, fontWeight: '700' }}>
                  {ses.pagesTurned} {t('common.pages')}
                </Text>
                <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                  {formatDuration(ses.durationSeconds)}
                </Text>
              </View>
            </View>
          ))}
        </View>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 24, paddingBottom: 48 },
  title: { fontSize: 28, fontWeight: '800', letterSpacing: -0.5, marginBottom: 18 },
  kpiGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 14, marginBottom: 22 },
  kpiCard: {
    flexGrow: 1,
    minWidth: 165,
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: 18,
    gap: 6,
  },
  kpiValue: { fontSize: 24, fontWeight: '800', marginTop: 4 },
  kpiLabel: { fontSize: 13, fontWeight: '600' },
  sectionCard: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: 18,
    marginBottom: 22,
  },
  sectionTitle: { fontSize: 17, fontWeight: '700' },
  barTrack: { height: 8, borderRadius: 99, overflow: 'hidden' },
  barFill: { height: '100%', borderRadius: 99 },
  sessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 14,
  },
});
