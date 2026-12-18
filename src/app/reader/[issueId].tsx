import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image as ExpoImage } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';
import {
  getIssueById,
  getPageAnnotation,
  getSeriesById,
  listBookmarks,
  listIssuesBySeries,
  recordReadingSession,
  savePageAnnotation,
  toggleBookmark,
  updateIssueProgress,
} from '@/db/repositories';
import { VISUAL_FILTER_LIST } from '@/reader/colorFilters';
import { ReaderCanvas } from '@/reader/components/ReaderCanvas';
import { detectPanelsForPageFile } from '@/reader/panelDetector';
import { playBookmarkHaptic, playPageTurnFeedback } from '@/reader/soundEffects';
import { buildSpreadSlots, findSpreadIndexForPage } from '@/reader/spreadLayout';
import { listExtractedPagesForIssue } from '@/services/archive/archiveExtractor';
import { useSettingsStore } from '@/store/settingsStore';
import { RADII } from '@/theme/tokens';
import {
  AnnotationStroke,
  Bookmark,
  Issue,
  PanelBox,
  ReaderMode,
  ReadingDirection,
  SeriesWithStats,
  VisualFilter,
} from '@/types/models';

export default function ReaderScreen() {
  const { issueId } = useLocalSearchParams<{ issueId: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { t } = useTranslation();

  const settings = useSettingsStore();
  const isLandscape = width > height;

  const [issue, setIssue] = useState<Issue | null>(null);
  const [series, setSeries] = useState<SeriesWithStats | null>(null);
  const [siblingIssues, setSiblingIssues] = useState<Issue[]>([]);
  const [pageUris, setPageUris] = useState<string[]>([]);
  const [currentPage, setCurrentPage] = useState(0);

  // Reader mode & visual preferences
  const [explicitMode, setExplicitMode] = useState<ReaderMode | null>(null);
  const [filter, setFilter] = useState<VisualFilter>(settings.defaultFilter);
  const [hudVisible, setHudVisible] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [bookmarksOpen, setBookmarksOpen] = useState(false);

  // Spread wide-page tracking (for Marvel double-page splashes)
  const [widePages, setWidePages] = useState<Set<number>>(() => new Set());

  // Guided View panels
  const [panelsState, setPanelsState] = useState<{ key: string; boxes: PanelBox[] }>({
    key: '',
    boxes: [],
  });
  const [panelIndex, setPanelIndex] = useState(-1); // -1 = full page

  // Bookmarks & Apple Pencil annotations
  const [bookmarks, setBookmarks] = useState<Bookmark[]>([]);
  const [pencilActive, setPencilActive] = useState(false);
  const [annotationsVisible, setAnnotationsVisible] = useState(true);
  const [pageStrokes, setPageStrokes] = useState<AnnotationStroke[]>([]);

  // Reading session tracking
  const sessionStartRef = useRef<number>(0);
  const pagesTurnedRef = useRef<number>(0);

  const mode: ReaderMode = useMemo(() => {
    if (explicitMode) return explicitMode;
    if (series?.readingDirection === 'vertical') return 'vertical';
    if (settings.autoSpreadLandscape && isLandscape) return 'spread';
    return 'single';
  }, [explicitMode, series?.readingDirection, settings.autoSpreadLandscape, isLandscape]);

  // Load issue, pages, series, bookmarks
  useEffect(() => {
    let cancelled = false;
    sessionStartRef.current = Date.now();
    pagesTurnedRef.current = 0;

    void (async () => {
      if (!issueId) return;
      const iss = await getIssueById(issueId);
      if (!iss || cancelled) return;

      const [ser, siblings, bms] = await Promise.all([
        getSeriesById(iss.seriesId),
        listIssuesBySeries(iss.seriesId),
        listBookmarks(iss.id),
      ]);
      if (cancelled) return;

      const pages = listExtractedPagesForIssue(iss.localDir);
      setIssue(iss);
      setSeries(ser);
      setSiblingIssues(siblings.filter((s) => s.downloadStatus === 'downloaded'));
      setBookmarks(bms);
      setPageUris(pages);
      setCurrentPage(Math.min(Math.max(0, iss.currentPage), Math.max(0, pages.length - 1)));
      setExplicitMode(null);
    })();

    return () => {
      cancelled = true;
    };
  }, [issueId]);

  // Record reading session on unmount or issue change
  useEffect(() => {
    return () => {
      if (issue && series && sessionStartRef.current > 0) {
        const durationSeconds = Math.round((Date.now() - sessionStartRef.current) / 1000);
        void recordReadingSession({
          issueId: issue.id,
          seriesId: series.id,
          startedAt: sessionStartRef.current,
          durationSeconds,
          pagesTurned: pagesTurnedRef.current,
          language: series.language,
        });
      }
    };
  }, [issue, series]);

  // Persist current page progress
  useEffect(() => {
    if (!issue || pageUris.length === 0) return;
    void updateIssueProgress(issue.id, currentPage, pageUris.length);
  }, [issue, currentPage, pageUris.length]);

  // Load Apple Pencil annotations for current page
  useEffect(() => {
    let cancelled = false;
    if (!issue) return;
    void getPageAnnotation(issue.id, currentPage).then((ann) => {
      if (!cancelled) {
        setPageStrokes(ann?.strokes ?? []);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [issue, currentPage]);

  const readingDirection: ReadingDirection =
    series?.readingDirection ?? settings.defaultReadingDirection;

  const currentPanelKey = issue ? `${issue.id}_${currentPage}_${readingDirection}` : '';
  const panels = panelsState.key === currentPanelKey ? panelsState.boxes : [];
  const detectingPanels = mode === 'guided' && currentPanelKey !== '' && panelsState.key !== currentPanelKey;

  // Detect panels when Guided View is active
  useEffect(() => {
    if (mode !== 'guided' || !issue || !pageUris[currentPage]) return;
    let cancelled = false;
    void detectPanelsForPageFile(issue.id, currentPage, pageUris[currentPage], readingDirection).then(
      (detected) => {
        if (!cancelled) {
          setPanelsState({ key: currentPanelKey, boxes: detected });
          setPanelIndex(detected.length > 0 ? 0 : -1);
        }
      }
    );
    return () => {
      cancelled = true;
    };
  }, [mode, issue, currentPage, pageUris, readingDirection, currentPanelKey]);

  const spreadSlots = useMemo(
    () =>
      buildSpreadSlots(pageUris.length, {
        coverSolo: settings.coverSoloInSpread,
        readingDirection,
        widePageIndices: widePages,
      }),
    [pageUris.length, settings.coverSoloInSpread, readingDirection, widePages]
  );

  const activeSpreadIndex = useMemo(
    () => findSpreadIndexForPage(spreadSlots, currentPage),
    [spreadSlots, currentPage]
  );

  const goToPage = useCallback(
    (nextPage: number, playFeedback = true) => {
      const clamped = Math.max(0, Math.min(pageUris.length - 1, nextPage));
      if (clamped !== currentPage) {
        pagesTurnedRef.current += 1;
        setCurrentPage(clamped);
        if (playFeedback) {
          playPageTurnFeedback({
            sound: settings.soundEffectsEnabled,
            haptics: settings.hapticsEnabled,
          });
        }
      }
    },
    [currentPage, pageUris.length, settings.soundEffectsEnabled, settings.hapticsEnabled]
  );

  const handleNavigateNext = useCallback(() => {
    if (mode === 'guided' && panels.length > 0) {
      if (panelIndex < panels.length - 1) {
        setPanelIndex((idx) => idx + 1);
        playPageTurnFeedback({
          sound: false,
          haptics: settings.hapticsEnabled,
        });
        return;
      }
      if (currentPage < pageUris.length - 1) {
        goToPage(currentPage + 1);
        return;
      }
    } else if (mode === 'spread') {
      const nextSlot = spreadSlots[activeSpreadIndex + 1];
      if (nextSlot) {
        goToPage(nextSlot.primaryPageIndex);
        return;
      }
    } else if (currentPage < pageUris.length - 1) {
      goToPage(currentPage + 1);
    }
  }, [
    mode,
    panels.length,
    panelIndex,
    currentPage,
    pageUris.length,
    spreadSlots,
    activeSpreadIndex,
    goToPage,
    settings.hapticsEnabled,
  ]);

  const handleNavigatePrev = useCallback(() => {
    if (mode === 'guided' && panels.length > 0) {
      if (panelIndex > 0) {
        setPanelIndex((idx) => idx - 1);
        playPageTurnFeedback({
          sound: false,
          haptics: settings.hapticsEnabled,
        });
        return;
      }
      if (currentPage > 0) {
        goToPage(currentPage - 1);
        return;
      }
    } else if (mode === 'spread') {
      const prevSlot = spreadSlots[activeSpreadIndex - 1];
      if (prevSlot) {
        goToPage(prevSlot.primaryPageIndex);
        return;
      }
    } else if (currentPage > 0) {
      goToPage(currentPage - 1);
    }
  }, [
    mode,
    panels.length,
    panelIndex,
    currentPage,
    spreadSlots,
    activeSpreadIndex,
    goToPage,
    settings.hapticsEnabled,
  ]);

  const handleStrokesChange = useCallback(
    (next: AnnotationStroke[]) => {
      setPageStrokes(next);
      if (issue) {
        void savePageAnnotation(issue.id, currentPage, next);
      }
    },
    [issue, currentPage]
  );

  const handleToggleBookmark = async () => {
    if (!issue) return;
    await toggleBookmark(issue.id, currentPage);
    playBookmarkHaptic(settings.hapticsEnabled);
    const updated = await listBookmarks(issue.id);
    setBookmarks(updated);
  };

  const handleReportDimensions = useCallback((pageIdx: number, w: number, h: number) => {
    if (w > 0 && h > 0 && w / h > 1.25) {
      setWidePages((prev) => {
        if (prev.has(pageIdx)) return prev;
        const copy = new Set(prev);
        copy.add(pageIdx);
        return copy;
      });
    }
  }, []);

  const isBookmarked = bookmarks.some((b) => b.pageIndex === currentPage);

  const siblingIndex = siblingIssues.findIndex((s) => s.id === issue?.id);
  const prevIssue = siblingIndex > 0 ? siblingIssues[siblingIndex - 1] : null;
  const nextIssue =
    siblingIndex >= 0 && siblingIndex < siblingIssues.length - 1
      ? siblingIssues[siblingIndex + 1]
      : null;

  if (!issue || pageUris.length === 0) {
    return (
      <View style={styles.loadingScreen}>
        <ActivityIndicator size="large" color="#E62429" />
        <Pressable onPress={() => router.back()} style={styles.closeFallback}>
          <Text style={{ color: '#F5F6FA', fontWeight: '700' }}>{t('common.close')}</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <ReaderCanvas
        pageUris={pageUris}
        currentPage={currentPage}
        mode={mode}
        readingDirection={readingDirection}
        filter={filter}
        viewportWidth={width}
        viewportHeight={height}
        spreadSlots={spreadSlots}
        activeSpreadIndex={activeSpreadIndex}
        panels={panels}
        panelIndex={panelIndex}
        spotlightDim={settings.guidedSpotlightEnabled}
        pencilActive={pencilActive}
        annotationsVisible={annotationsVisible}
        pageStrokes={pageStrokes}
        onChangeStrokes={handleStrokesChange}
        onClosePencil={() => setPencilActive(false)}
        onNavigateNext={handleNavigateNext}
        onNavigatePrev={handleNavigatePrev}
        onToggleHud={() => setHudVisible((v) => !v)}
        onVerticalPageChange={(idx) => goToPage(idx, false)}
        onReportPageDimensions={handleReportDimensions}
      />

      {/* Guided View subtle pill indicator */}
      {mode === 'guided' && !hudVisible && (
        <View style={[styles.guidedFloatingBadge, { bottom: insets.bottom + 14 }]}>
          <Text style={styles.guidedFloatingText}>
            {detectingPanels
              ? t('reader.guidedDetecting')
              : panelIndex >= 0
                ? t('reader.guidedPanel', { current: panelIndex + 1, total: panels.length })
                : t('reader.guidedFullPage')}
          </Text>
        </View>
      )}

      {/* Top Translucent HUD */}
      {hudVisible && !pencilActive && (
        <View style={[styles.topHud, { paddingTop: insets.top + 10 }]}>
          <Pressable onPress={() => router.back()} style={styles.hudIconBtn}>
            <Ionicons name="chevron-back" size={22} color="#F5F6FA" />
          </Pressable>

          <View style={styles.hudTitleBlock}>
            <Text style={styles.hudTitle} numberOfLines={1}>
              {issue.title}
            </Text>
            <Text style={styles.hudSubtitle}>
              {currentPage + 1} / {pageUris.length}
              {mode === 'guided' && panels.length > 0
                ? ` • ${
                    panelIndex >= 0
                      ? t('reader.guidedPanel', { current: panelIndex + 1, total: panels.length })
                      : t('reader.guidedFullPage')
                  }`
                : ''}
            </Text>
          </View>

          <View style={styles.hudActions}>
            {mode === 'guided' && (
              <Pressable
                onPress={() => setPanelIndex((idx) => (idx === -1 ? 0 : -1))}
                style={styles.hudPillBtn}
              >
                <Ionicons name="scan-outline" size={16} color="#F5F6FA" />
                <Text style={styles.hudPillText}>{t('reader.guidedFullPage')}</Text>
              </Pressable>
            )}

            <Pressable
              onPress={() => void handleToggleBookmark()}
              onLongPress={() => setBookmarksOpen(true)}
              style={styles.hudIconBtn}
            >
              <Ionicons
                name={isBookmarked ? 'bookmark' : 'bookmark-outline'}
                size={20}
                color={isBookmarked ? '#E62429' : '#F5F6FA'}
              />
            </Pressable>

            <Pressable onPress={() => setBookmarksOpen(true)} style={styles.hudIconBtn}>
              <Ionicons name="list-outline" size={20} color="#F5F6FA" />
            </Pressable>

            {mode !== 'guided' && (
              <Pressable
                onPress={() => {
                  setPencilActive(true);
                  setHudVisible(false);
                }}
                style={[styles.hudIconBtn, pageStrokes.length > 0 && styles.hudIconBtnAccent]}
              >
                <Ionicons name="pencil" size={19} color="#F5F6FA" />
              </Pressable>
            )}

            <Pressable onPress={() => setSettingsOpen(true)} style={styles.hudIconBtn}>
              <Ionicons name="options-outline" size={20} color="#F5F6FA" />
            </Pressable>
          </View>
        </View>
      )}

      {/* Bottom Scrubber & Mode Strip */}
      {hudVisible && !pencilActive && (
        <View style={[styles.bottomHud, { paddingBottom: Math.max(16, insets.bottom + 8) }]}>
          {/* Mode Quick Switcher */}
          <View style={styles.modeRow}>
            {(
              [
                { id: 'single', label: t('reader.modeSingle'), icon: 'document-outline' },
                { id: 'spread', label: t('reader.modeSpread'), icon: 'book-outline' },
                { id: 'guided', label: t('reader.modeGuided'), icon: 'grid-outline' },
                { id: 'vertical', label: t('reader.modeVertical'), icon: 'swap-vertical-outline' },
              ] as const
            ).map((opt) => {
              const active = mode === opt.id;
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => {
                    setExplicitMode(opt.id);
                  }}
                  style={[styles.modeChip, active && styles.modeChipActive]}
                >
                  <Ionicons name={opt.icon} size={15} color={active ? '#FFF' : '#B2B8C9'} />
                  <Text style={[styles.modeText, active && styles.modeTextActive]}>{opt.label}</Text>
                </Pressable>
              );
            })}
          </View>

          {/* Thumbnail Scrubber */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.thumbStrip}
          >
            {pageUris.map((uri, idx) => {
              const active = idx === currentPage;
              const bookmarked = bookmarks.some((b) => b.pageIndex === idx);
              return (
                <Pressable
                  key={idx}
                  onPress={() => goToPage(idx)}
                  style={[styles.thumbItem, active && styles.thumbItemActive]}
                >
                  <ExpoImage
                    source={{ uri }}
                    style={styles.thumbImg}
                    contentFit="cover"
                    cachePolicy="memory-disk"
                  />
                  <Text style={styles.thumbNum}>{idx + 1}</Text>
                  {bookmarked && <View style={styles.thumbDot} />}
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Prev / Next Issue shortcuts */}
          {(prevIssue || nextIssue) && (
            <View style={styles.siblingRow}>
              {prevIssue ? (
                <Pressable
                  onPress={() =>
                    router.replace({
                      pathname: '/reader/[issueId]',
                      params: { issueId: prevIssue.id },
                    })
                  }
                  style={styles.siblingBtn}
                >
                  <Ionicons name="play-skip-back" size={14} color="#F5F6FA" />
                  <Text style={styles.siblingText}>{t('reader.prevIssue')}</Text>
                </Pressable>
              ) : (
                <View />
              )}
              <Text style={styles.loupeHint}>{t('reader.loupeHint')}</Text>
              {nextIssue ? (
                <Pressable
                  onPress={() =>
                    router.replace({
                      pathname: '/reader/[issueId]',
                      params: { issueId: nextIssue.id },
                    })
                  }
                  style={styles.siblingBtn}
                >
                  <Text style={styles.siblingText}>{t('reader.nextIssue')}</Text>
                  <Ionicons name="play-skip-forward" size={14} color="#F5F6FA" />
                </Pressable>
              ) : (
                <View />
              )}
            </View>
          )}
        </View>
      )}

      {/* Reader Options Popover Modal */}
      <Modal
        visible={settingsOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setSettingsOpen(false)}
      >
        <Pressable style={styles.popoverBackdrop} onPress={() => setSettingsOpen(false)}>
          <Pressable style={styles.popoverCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.popoverTitle}>{t('reader.filterTitle')}</Text>
            <View style={styles.filterRow}>
              {VISUAL_FILTER_LIST.map((f) => {
                const active = filter === f;
                const labelKey =
                  f === 'normal'
                    ? 'reader.filterNormal'
                    : f === 'night'
                      ? 'reader.filterNight'
                      : f === 'sepia'
                        ? 'reader.filterSepia'
                        : f === 'contrast'
                          ? 'reader.filterContrast'
                          : 'reader.filterInvert';
                return (
                  <Pressable
                    key={f}
                    onPress={() => setFilter(f)}
                    style={[styles.filterChip, active && styles.filterChipActive]}
                  >
                    <Text style={[styles.filterText, active && styles.filterTextActive]}>
                      {t(labelKey)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <View style={styles.toggleList}>
              <Pressable
                onPress={() => setAnnotationsVisible((v) => !v)}
                style={styles.toggleRow}
              >
                <Text style={styles.toggleLabel}>{t('reader.pencilVisible')}</Text>
                <Ionicons
                  name={annotationsVisible ? 'eye' : 'eye-off'}
                  size={20}
                  color={annotationsVisible ? '#E62429' : '#788096'}
                />
              </Pressable>

              <Pressable
                onPress={() =>
                  void settings.updateSettings({
                    coverSoloInSpread: !settings.coverSoloInSpread,
                  })
                }
                style={styles.toggleRow}
              >
                <Text style={styles.toggleLabel}>{t('reader.coverSolo')}</Text>
                <Ionicons
                  name={settings.coverSoloInSpread ? 'checkbox' : 'square-outline'}
                  size={20}
                  color={settings.coverSoloInSpread ? '#E62429' : '#788096'}
                />
              </Pressable>

              <Pressable
                onPress={() =>
                  void settings.updateSettings({
                    guidedSpotlightEnabled: !settings.guidedSpotlightEnabled,
                  })
                }
                style={styles.toggleRow}
              >
                <Text style={styles.toggleLabel}>{t('reader.spotlight')}</Text>
                <Ionicons
                  name={settings.guidedSpotlightEnabled ? 'checkbox' : 'square-outline'}
                  size={20}
                  color={settings.guidedSpotlightEnabled ? '#E62429' : '#788096'}
                />
              </Pressable>

              <Pressable
                onPress={() =>
                  void settings.updateSettings({
                    soundEffectsEnabled: !settings.soundEffectsEnabled,
                  })
                }
                style={styles.toggleRow}
              >
                <Text style={styles.toggleLabel}>{t('reader.pageTurnSound')}</Text>
                <Ionicons
                  name={settings.soundEffectsEnabled ? 'volume-high' : 'volume-mute'}
                  size={20}
                  color={settings.soundEffectsEnabled ? '#E62429' : '#788096'}
                />
              </Pressable>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Bookmarks Modal */}
      <Modal
        visible={bookmarksOpen}
        transparent
        animationType="fade"
        onRequestClose={() => setBookmarksOpen(false)}
      >
        <Pressable style={styles.popoverBackdrop} onPress={() => setBookmarksOpen(false)}>
          <Pressable style={styles.popoverCard} onPress={(e) => e.stopPropagation()}>
            <Text style={styles.popoverTitle}>{t('reader.bookmarks')}</Text>
            {bookmarks.length === 0 ? (
              <Text style={{ color: '#788096', paddingVertical: 14 }}>
                {t('reader.noBookmarks')}
              </Text>
            ) : (
              <ScrollView style={{ maxHeight: 320 }}>
                {bookmarks.map((bm) => (
                  <Pressable
                    key={bm.id}
                    onPress={() => {
                      goToPage(bm.pageIndex);
                      setBookmarksOpen(false);
                    }}
                    style={styles.bookmarkRow}
                  >
                    <Ionicons name="bookmark" size={16} color="#E62429" />
                    <Text style={{ color: '#F5F6FA', fontWeight: '700', flex: 1 }}>
                      {t('series.pageProgress', {
                        current: bm.pageIndex + 1,
                        total: pageUris.length,
                      })}
                    </Text>
                    <Ionicons name="chevron-forward" size={16} color="#788096" />
                  </Pressable>
                ))}
              </ScrollView>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#050608' },
  loadingScreen: {
    flex: 1,
    backgroundColor: '#050608',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 18,
  },
  closeFallback: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
    backgroundColor: '#1C1F29',
  },
  topHud: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 18,
    paddingBottom: 12,
    backgroundColor: 'rgba(11, 12, 16, 0.88)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
    zIndex: 50,
  },
  hudIconBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hudIconBtnAccent: {
    backgroundColor: 'rgba(230, 36, 41, 0.45)',
  },
  hudTitleBlock: { flex: 1 },
  hudTitle: { color: '#F5F6FA', fontSize: 16, fontWeight: '800' },
  hudSubtitle: { color: '#B2B8C9', fontSize: 12, marginTop: 1 },
  hudActions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  hudPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 36,
    borderRadius: 18,
    backgroundColor: 'rgba(255,255,255,0.1)',
  },
  hudPillText: { color: '#F5F6FA', fontSize: 12, fontWeight: '700' },
  bottomHud: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    backgroundColor: 'rgba(11, 12, 16, 0.90)',
    borderTopWidth: 1,
    borderTopColor: 'rgba(255,255,255,0.08)',
    paddingTop: 12,
    paddingHorizontal: 18,
    gap: 12,
    zIndex: 50,
  },
  modeRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  modeChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  modeChipActive: { backgroundColor: '#E62429' },
  modeText: { color: '#B2B8C9', fontSize: 12, fontWeight: '700' },
  modeTextActive: { color: '#FFFFFF' },
  thumbStrip: { gap: 8, paddingVertical: 2 },
  thumbItem: {
    width: 46,
    alignItems: 'center',
    borderRadius: 6,
    padding: 2,
    borderWidth: 2,
    borderColor: 'transparent',
    position: 'relative',
  },
  thumbItemActive: { borderColor: '#E62429' },
  thumbImg: { width: 40, height: 60, borderRadius: 4, backgroundColor: '#1C1F29' },
  thumbNum: { color: '#B2B8C9', fontSize: 10, fontWeight: '700', marginTop: 2 },
  thumbDot: {
    position: 'absolute',
    top: 4,
    right: 4,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: '#E62429',
  },
  siblingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  siblingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  siblingText: { color: '#F5F6FA', fontSize: 12, fontWeight: '700' },
  loupeHint: { color: '#788096', fontSize: 11 },
  guidedFloatingBadge: {
    position: 'absolute',
    alignSelf: 'center',
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 999,
    backgroundColor: 'rgba(11, 12, 16, 0.78)',
    zIndex: 40,
  },
  guidedFloatingText: { color: '#F5F6FA', fontSize: 12, fontWeight: '700' },
  popoverBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  popoverCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#14161D',
    borderRadius: RADII.xl,
    borderWidth: 1,
    borderColor: '#2B3040',
    padding: 20,
    gap: 14,
  },
  popoverTitle: { color: '#F5F6FA', fontSize: 17, fontWeight: '800' },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: '#1C1F29',
    borderWidth: 1,
    borderColor: '#2B3040',
  },
  filterChipActive: { backgroundColor: '#E62429', borderColor: '#E62429' },
  filterText: { color: '#B2B8C9', fontSize: 13, fontWeight: '700' },
  filterTextActive: { color: '#FFFFFF' },
  toggleList: { gap: 4, marginTop: 4 },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 11,
    borderTopWidth: 1,
    borderTopColor: '#252936',
  },
  toggleLabel: { color: '#F5F6FA', fontSize: 14, fontWeight: '600' },
  bookmarkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#252936',
  },
});
