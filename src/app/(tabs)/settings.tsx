import React from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { clearAllPanelCaches } from '@/services/storage/paths';
import { useSettingsStore } from '@/store/settingsStore';
import { getTheme, RADII } from '@/theme/tokens';

export default function SettingsScreen() {
  const { t } = useTranslation();
  const settings = useSettingsStore();
  const theme = getTheme(settings.themeMode);

  const handleClearCache = () => {
    const removed = clearAllPanelCaches();
    Alert.alert(t('app.name'), `${t('settings.cacheCleared')} (${removed})`);
  };

  return (
    <ScrollView
      style={[styles.screen, { backgroundColor: theme.bg }]}
      contentContainerStyle={styles.content}
    >
      <Text style={[styles.title, { color: theme.text }]}>{t('settings.title')}</Text>

      {/* Appearance & Language */}
      <View
        style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
      >
        <Text style={[styles.sectionTitle, { color: theme.text }]}>
          {t('settings.appearance')}
        </Text>

        <View style={styles.row}>
          <Text style={[styles.label, { color: theme.text }]}>{t('settings.appLanguage')}</Text>
          <View style={styles.segmentRow}>
            {(
              [
                { id: 'cs', label: 'Čeština' },
                { id: 'en', label: 'English' },
              ] as const
            ).map((opt) => {
              const active = settings.appLanguage === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => void settings.updateSettings({ appLanguage: opt.id })}
                  style={[
                    styles.segBtn,
                    {
                      backgroundColor: active ? theme.accent : theme.surfaceElevated,
                      borderColor: active ? theme.accent : theme.border,
                    },
                  ]}
                >
                  <Text style={{ color: active ? '#FFF' : theme.textSecondary, fontWeight: '700' }}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={[styles.row, { borderTopWidth: 1, borderTopColor: theme.border }]}>
          <Text style={[styles.label, { color: theme.text }]}>{t('settings.theme')}</Text>
          <View style={styles.segmentRow}>
            {(
              [
                { id: 'dark', label: t('settings.themeDark') },
                { id: 'light', label: t('settings.themeLight') },
              ] as const
            ).map((opt) => {
              const active = settings.themeMode === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => void settings.updateSettings({ themeMode: opt.id })}
                  style={[
                    styles.segBtn,
                    {
                      backgroundColor: active ? theme.accent : theme.surfaceElevated,
                      borderColor: active ? theme.accent : theme.border,
                    },
                  ]}
                >
                  <Text style={{ color: active ? '#FFF' : theme.textSecondary, fontWeight: '700' }}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={[styles.row, { borderTopWidth: 1, borderTopColor: theme.border }]}>
          <Text style={[styles.label, { color: theme.text }]}>
            {t('settings.defaultContentLang')}
          </Text>
          <View style={styles.segmentRow}>
            {(
              [
                { id: 'all', label: 'EN + CS' },
                { id: 'en', label: 'EN' },
                { id: 'cs', label: 'CS' },
              ] as const
            ).map((opt) => {
              const active = settings.contentLanguage === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => void settings.updateSettings({ contentLanguage: opt.id })}
                  style={[
                    styles.segBtn,
                    {
                      backgroundColor: active ? theme.accent : theme.surfaceElevated,
                      borderColor: active ? theme.accent : theme.border,
                    },
                  ]}
                >
                  <Text style={{ color: active ? '#FFF' : theme.textSecondary, fontWeight: '700' }}>
                    {opt.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>

      {/* Reader Defaults */}
      <View
        style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
      >
        <Text style={[styles.sectionTitle, { color: theme.text }]}>
          {t('settings.readerDefaults')}
        </Text>

        <View style={styles.row}>
          <Text style={[styles.label, { color: theme.text }]}>
            {t('settings.autoSpreadLandscape')}
          </Text>
          <Switch
            value={settings.autoSpreadLandscape}
            onValueChange={(v) => void settings.updateSettings({ autoSpreadLandscape: v })}
            trackColor={{ true: theme.accent }}
          />
        </View>

        <View style={[styles.row, { borderTopWidth: 1, borderTopColor: theme.border }]}>
          <Text style={[styles.label, { color: theme.text }]}>{t('reader.coverSolo')}</Text>
          <Switch
            value={settings.coverSoloInSpread}
            onValueChange={(v) => void settings.updateSettings({ coverSoloInSpread: v })}
            trackColor={{ true: theme.accent }}
          />
        </View>

        <View style={[styles.row, { borderTopWidth: 1, borderTopColor: theme.border }]}>
          <Text style={[styles.label, { color: theme.text }]}>{t('settings.guidedSpotlight')}</Text>
          <Switch
            value={settings.guidedSpotlightEnabled}
            onValueChange={(v) => void settings.updateSettings({ guidedSpotlightEnabled: v })}
            trackColor={{ true: theme.accent }}
          />
        </View>

        <View style={[styles.row, { borderTopWidth: 1, borderTopColor: theme.border }]}>
          <Text style={[styles.label, { color: theme.text }]}>{t('settings.soundEffects')}</Text>
          <Switch
            value={settings.soundEffectsEnabled}
            onValueChange={(v) => void settings.updateSettings({ soundEffectsEnabled: v })}
            trackColor={{ true: theme.accent }}
          />
        </View>

        <View style={[styles.row, { borderTopWidth: 1, borderTopColor: theme.border }]}>
          <Text style={[styles.label, { color: theme.text }]}>{t('settings.haptics')}</Text>
          <Switch
            value={settings.hapticsEnabled}
            onValueChange={(v) => void settings.updateSettings({ hapticsEnabled: v })}
            trackColor={{ true: theme.accent }}
          />
        </View>
      </View>

      {/* Storage & LiveContainer Info */}
      <View
        style={[styles.card, { backgroundColor: theme.surface, borderColor: theme.border }]}
      >
        <Text style={[styles.sectionTitle, { color: theme.text }]}>{t('settings.storage')}</Text>

        <View style={styles.noteBox}>
          <Ionicons name="shield-checkmark-outline" size={20} color={theme.success} />
          <Text style={{ color: theme.textSecondary, flex: 1, fontSize: 13, lineHeight: 19 }}>
            {t('settings.liveContainerNote')}
          </Text>
        </View>

        <Pressable
          onPress={handleClearCache}
          style={[
            styles.actionBtn,
            { backgroundColor: theme.surfaceElevated, borderColor: theme.border },
          ]}
        >
          <Ionicons name="trash-bin-outline" size={18} color={theme.text} />
          <Text style={{ color: theme.text, fontWeight: '700' }}>{t('settings.clearCache')}</Text>
        </Pressable>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: 24, paddingBottom: 48, gap: 18 },
  title: { fontSize: 28, fontWeight: '800', letterSpacing: -0.5 },
  card: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: 18,
  },
  sectionTitle: { fontSize: 16, fontWeight: '800', marginBottom: 10 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 12,
    paddingVertical: 12,
  },
  label: { fontSize: 15, fontWeight: '600', flex: 1, minWidth: 200 },
  segmentRow: { flexDirection: 'row', gap: 8 },
  segBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  noteBox: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 8,
    alignItems: 'flex-start',
  },
  actionBtn: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: RADII.md,
    borderWidth: 1,
  },
});
