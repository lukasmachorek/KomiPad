import React from 'react';
import { Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import { useDownloadManager } from '@/services/downloadManager';
import { useSettingsStore } from '@/store/settingsStore';
import { getTheme, RADII } from '@/theme/tokens';

type NavKey = 'library' | 'discover' | 'downloads' | 'stats' | 'settings';

interface NavItem {
  key: NavKey;
  href: '/' | '/discover' | '/downloads' | '/stats' | '/settings';
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
}

const NAV_ITEMS: NavItem[] = [
  { key: 'library', href: '/', icon: 'albums-outline', activeIcon: 'albums' },
  { key: 'discover', href: '/discover', icon: 'compass-outline', activeIcon: 'compass' },
  { key: 'downloads', href: '/downloads', icon: 'cloud-download-outline', activeIcon: 'cloud-download' },
  { key: 'stats', href: '/stats', icon: 'bar-chart-outline', activeIcon: 'bar-chart' },
  { key: 'settings', href: '/settings', icon: 'settings-outline', activeIcon: 'settings' },
];

export function IPadShell({ children }: { children: React.ReactNode }) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const router = useRouter();
  const { t } = useTranslation();

  const themeMode = useSettingsStore((s) => s.themeMode);
  const theme = getTheme(themeMode);

  const activeDownloads = useDownloadManager(
    (s) => s.tasks.filter((task) => task.status === 'queued' || task.status === 'downloading').length
  );

  const isWide = width >= 720; // iPad Pro 11" is 834pt portrait / 1194pt landscape

  const isRouteActive = (href: NavItem['href']) => {
    if (href === '/') return pathname === '/' || pathname === '/index';
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  if (isWide) {
    return (
      <View style={[styles.wideRoot, { backgroundColor: theme.bg }]}>
        <View
          style={[
            styles.sidebar,
            {
              backgroundColor: theme.surface,
              borderRightColor: theme.border,
              paddingTop: insets.top + 18,
              paddingBottom: insets.bottom + 16,
            },
          ]}
        >
          <View style={styles.brandRow}>
            <View style={[styles.brandBadge, { backgroundColor: theme.accent }]}>
              <Text style={styles.brandBadgeText}>K</Text>
            </View>
            <View>
              <Text style={[styles.brandTitle, { color: theme.text }]}>{t('app.name')}</Text>
              <Text style={[styles.brandSub, { color: theme.textMuted }]}>iPad Pro</Text>
            </View>
          </View>

          <View style={styles.sidebarNav}>
            {NAV_ITEMS.map((item) => {
              const active = isRouteActive(item.href);
              return (
                <Pressable
                  key={item.key}
                  onPress={() => router.replace(item.href)}
                  style={({ pressed }) => [
                    styles.navBtn,
                    active && { backgroundColor: theme.accentSoft },
                    pressed && { opacity: 0.8 },
                  ]}
                >
                  <Ionicons
                    name={active ? item.activeIcon : item.icon}
                    size={21}
                    color={active ? theme.accent : theme.textSecondary}
                  />
                  <Text
                    style={[
                      styles.navLabel,
                      { color: active ? theme.text : theme.textSecondary },
                      active && styles.navLabelActive,
                    ]}
                  >
                    {t(`nav.${item.key}`)}
                  </Text>
                  {item.key === 'downloads' && activeDownloads > 0 && (
                    <View style={[styles.badge, { backgroundColor: theme.accent }]}>
                      <Text style={styles.badgeText}>{activeDownloads}</Text>
                    </View>
                  )}
                </Pressable>
              );
            })}
          </View>
        </View>

        <View style={[styles.contentArea, { paddingTop: insets.top }]}>{children}</View>
      </View>
    );
  }

  // Narrow iPad Split-View / Slide Over compact bottom tab bar
  return (
    <View style={[styles.compactRoot, { backgroundColor: theme.bg }]}>
      <View style={[styles.contentArea, { paddingTop: insets.top }]}>{children}</View>
      <View
        style={[
          styles.bottomBar,
          {
            backgroundColor: theme.surface,
            borderTopColor: theme.border,
            paddingBottom: Math.max(10, insets.bottom),
          },
        ]}
      >
        {NAV_ITEMS.map((item) => {
          const active = isRouteActive(item.href);
          return (
            <Pressable
              key={item.key}
              onPress={() => router.replace(item.href)}
              style={styles.bottomTab}
            >
              <View style={styles.iconWrap}>
                <Ionicons
                  name={active ? item.activeIcon : item.icon}
                  size={22}
                  color={active ? theme.accent : theme.textSecondary}
                />
                {item.key === 'downloads' && activeDownloads > 0 && (
                  <View style={[styles.miniBadge, { backgroundColor: theme.accent }]}>
                    <Text style={styles.miniBadgeText}>{activeDownloads}</Text>
                  </View>
                )}
              </View>
              <Text
                style={[
                  styles.bottomLabel,
                  { color: active ? theme.accent : theme.textMuted },
                ]}
                numberOfLines={1}
              >
                {t(`nav.${item.key}`)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wideRoot: {
    flex: 1,
    flexDirection: 'row',
  },
  compactRoot: {
    flex: 1,
  },
  sidebar: {
    width: 220,
    borderRightWidth: 1,
    paddingHorizontal: 14,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 8,
    marginBottom: 28,
  },
  brandBadge: {
    width: 38,
    height: 38,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandBadgeText: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '900',
  },
  brandTitle: {
    fontSize: 19,
    fontWeight: '800',
    letterSpacing: -0.3,
  },
  brandSub: {
    fontSize: 11,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  sidebarNav: {
    gap: 6,
  },
  navBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 12,
    paddingVertical: 12,
    borderRadius: RADII.md,
  },
  navLabel: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
  },
  navLabelActive: {
    fontWeight: '700',
  },
  badge: {
    minWidth: 22,
    height: 22,
    borderRadius: 11,
    paddingHorizontal: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '800',
  },
  contentArea: {
    flex: 1,
  },
  bottomBar: {
    flexDirection: 'row',
    borderTopWidth: 1,
    paddingTop: 8,
    paddingHorizontal: 8,
  },
  bottomTab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  iconWrap: {
    position: 'relative',
  },
  miniBadge: {
    position: 'absolute',
    top: -5,
    right: -10,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniBadgeText: {
    color: '#FFFFFF',
    fontSize: 10,
    fontWeight: '800',
  },
  bottomLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
});
