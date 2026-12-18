import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { SeriesCoverCard } from '@/components/SeriesCoverCard';
import {
  addOpdsSource,
  addPaperbackRepo,
  createSqlitePaperbackStateAdapter,
  deleteOpdsSource,
  deletePaperbackRepo,
  listInstalledPaperbackSources,
  listOpdsSources,
  listPaperbackRepos,
  saveInstalledPaperbackSource,
  uninstallPaperbackSource,
} from '@/db/repositories';
import { ContentLanguageFilter } from '@/i18n';
import { useDownloadManager } from '@/services/downloadManager';
import {
  fetchPaperbackRepositoryManifest,
  fetchPaperbackSourceScript,
  PaperbackManifestSource,
} from '@/services/paperback/repoClient';
import {
  InstalledPaperbackSource,
  listPaperbackExtensionIssues,
  searchPaperbackExtension,
} from '@/services/paperback/runtime';
import {
  getInternetArchiveIssues,
  searchInternetArchiveComics,
} from '@/services/sources/internetArchiveSource';
import { listMangaDexChapters, searchMangaDex } from '@/services/sources/mangadexSource';
import { buildBasicAuthHeader, fetchOpdsFeed } from '@/services/sources/opdsSource';
import { OpdsCatalogNode, RemoteIssueItem, RemoteSeriesItem } from '@/services/sources/types';
import { useSettingsStore } from '@/store/settingsStore';
import { getTheme, RADII } from '@/theme/tokens';
import { OpdsSourceConfig, PaperbackRepoConfig } from '@/types/models';

type SourceTab = 'archive' | 'mangadex' | 'opds' | 'paperback';

export default function DiscoverScreen() {
  const { t } = useTranslation();
  const { width } = useWindowDimensions();

  const themeMode = useSettingsStore((s) => s.themeMode);
  const defaultContentLang = useSettingsStore((s) => s.contentLanguage);
  const theme = getTheme(themeMode);

  const enqueueIssue = useDownloadManager((s) => s.enqueueIssue);
  const enqueueSeriesBatch = useDownloadManager((s) => s.enqueueSeriesBatch);

  const [sourceTab, setSourceTab] = useState<SourceTab>('archive');
  const [langFilter, setLangFilter] = useState<ContentLanguageFilter>(defaultContentLang);
  const [searchText, setSearchText] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [results, setResults] = useState<RemoteSeriesItem[]>([]);

  // OPDS server state
  const [opdsServers, setOpdsServers] = useState<OpdsSourceConfig[]>([]);
  const [activeOpdsServer, setActiveOpdsServer] = useState<OpdsSourceConfig | null>(null);
  const [opdsNode, setOpdsNode] = useState<OpdsCatalogNode | null>(null);
  const [opdsHistory, setOpdsHistory] = useState<string[]>([]);
  const [addServerModal, setAddServerModal] = useState(false);
  const [newOpdsName, setNewOpdsName] = useState('');
  const [newOpdsUrl, setNewOpdsUrl] = useState('');
  const [newOpdsUser, setNewOpdsUser] = useState('');
  const [newOpdsPass, setNewOpdsPass] = useState('');

  // Paperback extension host state
  const [pbRepos, setPbRepos] = useState<PaperbackRepoConfig[]>([]);
  const [pbInstalled, setPbInstalled] = useState<InstalledPaperbackSource[]>([]);
  const [activePbSource, setActivePbSource] = useState<InstalledPaperbackSource | null>(null);
  const [pbRepoModal, setPbRepoModal] = useState(false);
  const [newPbRepoUrl, setNewPbRepoUrl] = useState('');
  const [addingPbRepo, setAddingPbRepo] = useState(false);
  const [browsingRepoId, setBrowsingRepoId] = useState<string | null>(null);
  const [repoCatalogSources, setRepoCatalogSources] = useState<PaperbackManifestSource[]>([]);
  const [installingSourceId, setInstallingSourceId] = useState<string | null>(null);

  // Series detail modal for downloading issues
  const [selectedSeries, setSelectedSeries] = useState<RemoteSeriesItem | null>(null);
  const [seriesIssues, setSeriesIssues] = useState<RemoteIssueItem[]>([]);
  const [loadingIssues, setLoadingIssues] = useState(false);

  const contentWidth = width >= 720 ? width - 220 : width;
  const columns = contentWidth >= 900 ? 5 : contentWidth >= 600 ? 4 : 2;
  const cardWidth = Math.floor((contentWidth - 48 - 18 * (columns - 1)) / columns);

  const refreshSavedSources = async () => {
    const [opds, repos, installed] = await Promise.all([
      listOpdsSources(),
      listPaperbackRepos(),
      listInstalledPaperbackSources(),
    ]);
    setOpdsServers(opds);
    setPbRepos(repos);
    setPbInstalled(installed);
  };

  useEffect(() => {
    let cancelled = false;
    void Promise.all([
      listOpdsSources(),
      listPaperbackRepos(),
      listInstalledPaperbackSources(),
    ]).then(([opds, repos, installed]) => {
      if (!cancelled) {
        setOpdsServers(opds);
        setPbRepos(repos);
        setPbInstalled(installed);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const runSearch = async (tab = sourceTab, q = searchText, lang = langFilter) => {
    if (tab === 'opds') return;
    if (tab === 'paperback') {
      if (!activePbSource) return;
      setLoading(true);
      setErrorMsg(null);
      try {
        const items = await searchPaperbackExtension(
          activePbSource,
          q,
          createSqlitePaperbackStateAdapter(activePbSource.id)
        );
        setResults(items);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : String(err));
        setResults([]);
      } finally {
        setLoading(false);
      }
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    try {
      const items =
        tab === 'archive'
          ? await searchInternetArchiveComics(q, lang, 24)
          : await searchMangaDex(q, lang, 24);
      setResults(items);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
      setResults([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (sourceTab === 'opds') return;
    if (sourceTab === 'paperback' && !activePbSource) return;

    let cancelled = false;
    const fetchPromise =
      sourceTab === 'archive'
        ? searchInternetArchiveComics(searchText, langFilter, 24)
        : sourceTab === 'mangadex'
          ? searchMangaDex(searchText, langFilter, 24)
          : searchPaperbackExtension(
              activePbSource!,
              searchText,
              createSqlitePaperbackStateAdapter(activePbSource!.id)
            );

    void Promise.resolve()
      .then(() => {
        if (!cancelled) {
          setLoading(true);
          setErrorMsg(null);
        }
        return fetchPromise;
      })
      .then((items) => {
        if (!cancelled) {
          setResults(items);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(err instanceof Error ? err.message : String(err));
          setResults([]);
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sourceTab, langFilter, activePbSource]);

  const openOpdsUrl = async (server: OpdsSourceConfig, url: string, pushHistory = false) => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const auth = buildBasicAuthHeader(server.username, server.password);
      const node = await fetchOpdsFeed(url, auth);
      setActiveOpdsServer(server);
      setOpdsNode(node);
      if (pushHistory) {
        setOpdsHistory((h) => [...h, url]);
      } else {
        setOpdsHistory([url]);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const handleAddOpdsServer = async () => {
    if (!newOpdsName.trim() || !newOpdsUrl.trim()) return;
    await addOpdsSource({
      name: newOpdsName,
      url: newOpdsUrl,
      username: newOpdsUser || null,
      password: newOpdsPass || null,
    });
    setNewOpdsName('');
    setNewOpdsUrl('');
    setNewOpdsUser('');
    setNewOpdsPass('');
    setAddServerModal(false);
    await refreshSavedSources();
  };

  const handleAddPaperbackRepo = async () => {
    if (!newPbRepoUrl.trim()) return;
    setAddingPbRepo(true);
    try {
      const manifest = await fetchPaperbackRepositoryManifest(newPbRepoUrl);
      const savedRepo = await addPaperbackRepo(manifest.repoName, manifest.baseUrl);
      setNewPbRepoUrl('');
      setPbRepoModal(false);
      await refreshSavedSources();
      setBrowsingRepoId(savedRepo.id);
      setRepoCatalogSources(manifest.sources);
      Alert.alert(
        manifest.repoName,
        t('discover.pbLoadedSources', { count: manifest.sources.length })
      );
    } catch (err) {
      Alert.alert(t('common.failed'), err instanceof Error ? err.message : String(err));
    } finally {
      setAddingPbRepo(false);
    }
  };

  const handleBrowsePbRepo = async (repo: PaperbackRepoConfig) => {
    if (browsingRepoId === repo.id) {
      setBrowsingRepoId(null);
      setRepoCatalogSources([]);
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    try {
      const manifest = await fetchPaperbackRepositoryManifest(repo.baseUrl);
      setBrowsingRepoId(repo.id);
      setRepoCatalogSources(manifest.sources);
    } catch (err) {
      Alert.alert(t('common.failed'), err instanceof Error ? err.message : String(err));
    } finally {
      setLoading(false);
    }
  };

  const handleInstallPbSource = async (repoId: string, src: PaperbackManifestSource) => {
    setInstallingSourceId(src.id);
    try {
      const script = await fetchPaperbackSourceScript(src.sourceJsUrl);
      const saved = await saveInstalledPaperbackSource({
        repoId,
        sourceId: src.id,
        name: src.name,
        version: src.version,
        iconUrl: src.iconUrl,
        author: src.author,
        description: src.description,
        websiteBaseURL: src.websiteBaseURL,
        sourceJs: script,
      });
      await refreshSavedSources();
      setActivePbSource(saved);
    } catch (err) {
      Alert.alert(t('common.failed'), err instanceof Error ? err.message : String(err));
    } finally {
      setInstallingSourceId(null);
    }
  };

  const openSeriesDetail = async (item: RemoteSeriesItem) => {
    setSelectedSeries(item);
    setSeriesIssues([]);
    setLoadingIssues(true);
    try {
      if (item.sourceType === 'archive') {
        const issues = await getInternetArchiveIssues(item.sourceId, item.language);
        setSeriesIssues(issues);
      } else if (item.sourceType === 'mangadex') {
        const chapters = await listMangaDexChapters(item.sourceId, langFilter);
        setSeriesIssues(chapters);
      } else if (item.sourceType === 'opds' && item.feedUrl) {
        const node = await fetchOpdsFeed(item.feedUrl, item.authHeader);
        setSeriesIssues(node.acquisitions);
      } else if (item.sourceType === 'paperback' && activePbSource && item.feedUrl) {
        const issues = await listPaperbackExtensionIssues(
          activePbSource,
          item.feedUrl,
          createSqlitePaperbackStateAdapter(activePbSource.id)
        );
        setSeriesIssues(issues);
      }
    } catch (err) {
      Alert.alert(t('common.failed'), err instanceof Error ? err.message : String(err));
    } finally {
      setLoadingIssues(false);
    }
  };

  const handleDownloadAll = () => {
    if (!selectedSeries || seriesIssues.length === 0) return;
    const count = enqueueSeriesBatch(selectedSeries, seriesIssues);
    Alert.alert(t('app.name'), `${t('discover.queuedForDownload')} (${count})`);
  };

  return (
    <View style={[styles.screen, { backgroundColor: theme.bg }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <Text style={[styles.pageTitle, { color: theme.text }]}>{t('discover.title')}</Text>

        {/* Source Switcher */}
        <View style={styles.sourceBar}>
          {(
            [
              { id: 'archive', label: t('discover.sourceArchive'), icon: 'library-outline' },
              { id: 'mangadex', label: t('discover.sourceMangadex'), icon: 'globe-outline' },
              { id: 'opds', label: t('discover.sourceOpds'), icon: 'server-outline' },
              { id: 'paperback', label: t('discover.sourcePaperback'), icon: 'extension-puzzle-outline' },
            ] as const
          ).map((tab) => {
            const active = sourceTab === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => {
                  setSourceTab(tab.id);
                  setErrorMsg(null);
                  if (tab.id === 'paperback' && !activePbSource && pbInstalled.length > 0) {
                    setActivePbSource(pbInstalled[0]);
                  }
                }}
                style={[
                  styles.sourcePill,
                  {
                    backgroundColor: active ? theme.accent : theme.surface,
                    borderColor: active ? theme.accent : theme.border,
                  },
                ]}
              >
                <Ionicons
                  name={tab.icon}
                  size={16}
                  color={active ? '#FFFFFF' : theme.textSecondary}
                />
                <Text
                  style={[
                    styles.sourcePillText,
                    { color: active ? '#FFFFFF' : theme.textSecondary },
                  ]}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Online Search + Language Filter (Archive & MangaDex) */}
        {(sourceTab === 'archive' || sourceTab === 'mangadex') && (
          <View style={styles.searchSection}>
            <View style={styles.searchRow}>
              <View
                style={[
                  styles.searchBox,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Ionicons name="search" size={18} color={theme.textMuted} />
                <TextInput
                  value={searchText}
                  onChangeText={setSearchText}
                  onSubmitEditing={() => void runSearch()}
                  placeholder={t('discover.searchPlaceholder')}
                  placeholderTextColor={theme.textMuted}
                  returnKeyType="search"
                  style={[styles.searchInput, { color: theme.text }]}
                />
              </View>
              <Pressable
                onPress={() => void runSearch()}
                style={[styles.searchBtn, { backgroundColor: theme.accent }]}
              >
                <Text style={styles.searchBtnText}>{t('common.search')}</Text>
              </Pressable>
            </View>

            <View style={styles.langRow}>
              <Text style={[styles.langLabel, { color: theme.textSecondary }]}>
                {t('discover.contentLanguage')}:
              </Text>
              {(['all', 'en', 'cs'] as const).map((code) => {
                const active = langFilter === code;
                return (
                  <Pressable
                    key={code}
                    onPress={() => setLangFilter(code)}
                    style={[
                      styles.langChip,
                      {
                        backgroundColor: active ? theme.accentSoft : theme.surface,
                        borderColor: active ? theme.accent : theme.border,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.langChipText,
                        { color: active ? theme.accent : theme.textSecondary },
                      ]}
                    >
                      {code === 'all' ? 'EN + CS' : code.toUpperCase()}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {langFilter === 'cs' && (
              <Text style={[styles.czechHint, { color: theme.textMuted }]}>
                {t('discover.czechNote')}
              </Text>
            )}
          </View>
        )}

        {/* Paperback Extensions Manager & Browser */}
        {sourceTab === 'paperback' && (
          <View style={styles.opdsSection}>
            <View style={styles.opdsHeader}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>
                {t('discover.pbRepos')}
              </Text>
              <Pressable
                onPress={() => setPbRepoModal(true)}
                style={[styles.searchBtn, { backgroundColor: theme.accent }]}
              >
                <Ionicons name="add" size={18} color="#FFF" />
                <Text style={styles.searchBtnText}>{t('discover.addPbRepo')}</Text>
              </Pressable>
            </View>

            {pbRepos.length === 0 ? (
              <View
                style={[
                  styles.emptyBox,
                  { backgroundColor: theme.surface, borderColor: theme.border },
                ]}
              >
                <Ionicons name="extension-puzzle-outline" size={38} color={theme.textMuted} />
                <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                  {t('discover.pbNoRepos')}
                </Text>
              </View>
            ) : (
              <View style={{ gap: 10 }}>
                {pbRepos.map((repo) => {
                  const expanded = browsingRepoId === repo.id;
                  return (
                    <View
                      key={repo.id}
                      style={[
                        styles.pbRepoCard,
                        { backgroundColor: theme.surface, borderColor: theme.border },
                      ]}
                    >
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                        <Pressable
                          style={{ flex: 1 }}
                          onPress={() => void handleBrowsePbRepo(repo)}
                        >
                          <Text style={[styles.serverName, { color: theme.text }]}>{repo.name}</Text>
                          <Text style={[styles.serverUrl, { color: theme.textMuted }]} numberOfLines={1}>
                            {repo.baseUrl}
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() => void handleBrowsePbRepo(repo)}
                          style={[
                            styles.dlBtn,
                            { backgroundColor: theme.surfaceElevated },
                          ]}
                        >
                          <Ionicons
                            name={expanded ? 'chevron-up' : 'chevron-down'}
                            size={16}
                            color={theme.text}
                          />
                        </Pressable>
                        <Pressable
                          onPress={() =>
                            void deletePaperbackRepo(repo.id).then(() => {
                              if (browsingRepoId === repo.id) {
                                setBrowsingRepoId(null);
                                setRepoCatalogSources([]);
                              }
                              return refreshSavedSources();
                            })
                          }
                          style={{ padding: 6 }}
                        >
                          <Ionicons name="trash-outline" size={18} color={theme.danger} />
                        </Pressable>
                      </View>

                      {expanded && repoCatalogSources.length > 0 && (
                        <View style={{ marginTop: 12, gap: 8 }}>
                          {repoCatalogSources.map((src) => {
                            const existing = pbInstalled.find(
                              (inst) => inst.repoId === repo.id && inst.sourceId === src.id
                            );
                            const busy = installingSourceId === src.id;
                            return (
                              <View
                                key={src.id}
                                style={[
                                  styles.pbSourceRow,
                                  { borderTopColor: theme.border },
                                ]}
                              >
                                <View style={{ flex: 1 }}>
                                  <Text style={{ color: theme.text, fontWeight: '700' }}>
                                    {src.name}{' '}
                                    <Text style={{ color: theme.textMuted, fontWeight: '500' }}>
                                      v{src.version}
                                    </Text>
                                  </Text>
                                  {src.description ? (
                                    <Text
                                      style={{ color: theme.textSecondary, fontSize: 12 }}
                                      numberOfLines={2}
                                    >
                                      {src.description}
                                    </Text>
                                  ) : null}
                                </View>
                                <Pressable
                                  disabled={busy}
                                  onPress={() => void handleInstallPbSource(repo.id, src)}
                                  style={[
                                    styles.dlBtn,
                                    {
                                      backgroundColor: existing
                                        ? theme.surfaceElevated
                                        : theme.accent,
                                    },
                                  ]}
                                >
                                  {busy ? (
                                    <ActivityIndicator size="small" color="#FFF" />
                                  ) : (
                                    <Text
                                      style={{
                                        color: existing ? theme.success : '#FFF',
                                        fontSize: 12,
                                        fontWeight: '700',
                                      }}
                                    >
                                      {existing ? 'OK / Update' : t('discover.pbInstall')}
                                    </Text>
                                  )}
                                </Pressable>
                              </View>
                            );
                          })}
                        </View>
                      )}
                    </View>
                  );
                })}
              </View>
            )}

            {/* Installed Extensions Chips */}
            {pbInstalled.length > 0 && (
              <View style={{ gap: 10, marginTop: 8 }}>
                <Text style={[styles.sectionTitle, { color: theme.text }]}>
                  {t('discover.pbInstalled')}
                </Text>
                <View style={styles.sourceBar}>
                  {pbInstalled.map((inst) => {
                    const active = activePbSource?.id === inst.id;
                    return (
                      <View
                        key={inst.id}
                        style={[
                          styles.sourcePill,
                          {
                            backgroundColor: active ? theme.accentSoft : theme.surface,
                            borderColor: active ? theme.accent : theme.border,
                          },
                        ]}
                      >
                        <Pressable
                          onPress={() => setActivePbSource(inst)}
                          style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
                        >
                          <Ionicons
                            name="cube-outline"
                            size={15}
                            color={active ? theme.accent : theme.textSecondary}
                          />
                          <Text
                            style={[
                              styles.sourcePillText,
                              { color: active ? theme.accent : theme.text },
                            ]}
                          >
                            {inst.name}
                          </Text>
                        </Pressable>
                        <Pressable
                          onPress={() =>
                            void uninstallPaperbackSource(inst.id).then(() => {
                              if (activePbSource?.id === inst.id) {
                                setActivePbSource(null);
                                setResults([]);
                              }
                              return refreshSavedSources();
                            })
                          }
                          style={{ marginLeft: 4 }}
                        >
                          <Ionicons name="close-circle" size={16} color={theme.textMuted} />
                        </Pressable>
                      </View>
                    );
                  })}
                </View>

                {activePbSource ? (
                  <View style={styles.searchRow}>
                    <View
                      style={[
                        styles.searchBox,
                        { backgroundColor: theme.surface, borderColor: theme.border },
                      ]}
                    >
                      <Ionicons name="search" size={18} color={theme.textMuted} />
                      <TextInput
                        value={searchText}
                        onChangeText={setSearchText}
                        onSubmitEditing={() => void runSearch('paperback')}
                        placeholder={`${t('common.search')} (${activePbSource.name})...`}
                        placeholderTextColor={theme.textMuted}
                        returnKeyType="search"
                        style={[styles.searchInput, { color: theme.text }]}
                      />
                    </View>
                    <Pressable
                      onPress={() => void runSearch('paperback')}
                      style={[styles.searchBtn, { backgroundColor: theme.accent }]}
                    >
                      <Text style={styles.searchBtnText}>{t('common.search')}</Text>
                    </Pressable>
                  </View>
                ) : (
                  <Text style={{ color: theme.textMuted, fontSize: 13 }}>
                    {t('discover.pbSelectExtension')}
                  </Text>
                )}
              </View>
            )}
          </View>
        )}

        {/* OPDS Server Browser */}
        {sourceTab === 'opds' && (
          <View style={styles.opdsSection}>
            <View style={styles.opdsHeader}>
              <Text style={[styles.sectionTitle, { color: theme.text }]}>
                {activeOpdsServer ? activeOpdsServer.name : t('discover.sourceOpds')}
              </Text>
              <View style={{ flexDirection: 'row', gap: 10 }}>
                {activeOpdsServer && (
                  <Pressable
                    onPress={() => {
                      if (opdsHistory.length > 1) {
                        const prev = opdsHistory[opdsHistory.length - 2];
                        setOpdsHistory((h) => h.slice(0, -1));
                        void openOpdsUrl(activeOpdsServer, prev, false);
                      } else {
                        setActiveOpdsServer(null);
                        setOpdsNode(null);
                      }
                    }}
                    style={[
                      styles.secondaryBtn,
                      { backgroundColor: theme.surface, borderColor: theme.border },
                    ]}
                  >
                    <Ionicons name="arrow-back" size={16} color={theme.text} />
                    <Text style={{ color: theme.text, fontWeight: '600' }}>Back</Text>
                  </Pressable>
                )}
                <Pressable
                  onPress={() => setAddServerModal(true)}
                  style={[styles.searchBtn, { backgroundColor: theme.accent }]}
                >
                  <Ionicons name="add" size={18} color="#FFF" />
                  <Text style={styles.searchBtnText}>{t('discover.addServer')}</Text>
                </Pressable>
              </View>
            </View>

            {!activeOpdsServer ? (
              opdsServers.length === 0 ? (
                <View
                  style={[
                    styles.emptyBox,
                    { backgroundColor: theme.surface, borderColor: theme.border },
                  ]}
                >
                  <Ionicons name="server-outline" size={38} color={theme.textMuted} />
                  <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                    {t('discover.noOpdsServers')}
                  </Text>
                </View>
              ) : (
                <View style={{ gap: 10 }}>
                  {opdsServers.map((srv) => (
                    <View
                      key={srv.id}
                      style={[
                        styles.serverRow,
                        { backgroundColor: theme.surface, borderColor: theme.border },
                      ]}
                    >
                      <Pressable
                        style={{ flex: 1 }}
                        onPress={() => void openOpdsUrl(srv, srv.url, false)}
                      >
                        <Text style={[styles.serverName, { color: theme.text }]}>{srv.name}</Text>
                        <Text style={[styles.serverUrl, { color: theme.textMuted }]} numberOfLines={1}>
                          {srv.url}
                        </Text>
                      </Pressable>
                      <Pressable
                        onPress={() => void deleteOpdsSource(srv.id).then(refreshSavedSources)}
                        style={{ padding: 8 }}
                      >
                        <Ionicons name="trash-outline" size={18} color={theme.danger} />
                      </Pressable>
                    </View>
                  ))}
                </View>
              )
            ) : opdsNode ? (
              <View style={{ gap: 16 }}>
                {opdsNode.navigationLinks.length > 0 && (
                  <View style={{ gap: 8 }}>
                    {opdsNode.navigationLinks.map((nav) => (
                      <Pressable
                        key={nav.href}
                        onPress={() => void openOpdsUrl(activeOpdsServer, nav.href, true)}
                        style={[
                          styles.serverRow,
                          { backgroundColor: theme.surface, borderColor: theme.border },
                        ]}
                      >
                        <Ionicons name="folder-outline" size={18} color={theme.accent} />
                        <Text style={[styles.serverName, { color: theme.text, flex: 1 }]}>
                          {nav.title}
                        </Text>
                        <Ionicons name="chevron-forward" size={18} color={theme.textMuted} />
                      </Pressable>
                    ))}
                  </View>
                )}

                {opdsNode.entries.length > 0 && (
                  <View style={styles.grid}>
                    {opdsNode.entries.map((entry) => (
                      <SeriesCoverCard
                        key={entry.sourceId}
                        title={entry.title}
                        subtitle={entry.publisher}
                        coverUri={entry.coverUrl}
                        language={entry.language}
                        width={cardWidth}
                        theme={theme}
                        onPress={() => void openSeriesDetail(entry)}
                      />
                    ))}
                  </View>
                )}

                {opdsNode.acquisitions.length > 0 && (
                  <View style={{ gap: 8 }}>
                    {opdsNode.acquisitions.map((acq) => (
                      <View
                        key={acq.sourceIssueId}
                        style={[
                          styles.serverRow,
                          { backgroundColor: theme.surface, borderColor: theme.border },
                        ]}
                      >
                        <View style={{ flex: 1 }}>
                          <Text style={[styles.serverName, { color: theme.text }]}>{acq.title}</Text>
                          <Text style={[styles.serverUrl, { color: theme.textMuted }]}>
                            {acq.fileFormat.toUpperCase()} • {acq.language.toUpperCase()}
                          </Text>
                        </View>
                        <Pressable
                          onPress={() => {
                            enqueueIssue(
                              {
                                sourceType: 'opds',
                                sourceId: activeOpdsServer.id,
                                title: opdsNode.title || activeOpdsServer.name,
                                publisher: activeOpdsServer.name,
                                language: acq.language,
                                readingDirection: 'ltr',
                                authHeader: acq.authHeader,
                              },
                              acq
                            );
                            Alert.alert(t('app.name'), t('discover.queuedForDownload'));
                          }}
                          style={[styles.dlBtn, { backgroundColor: theme.accent }]}
                        >
                          <Ionicons name="cloud-download-outline" size={16} color="#FFF" />
                          <Text style={styles.dlBtnText}>{t('common.download')}</Text>
                        </Pressable>
                      </View>
                    ))}
                  </View>
                )}
              </View>
            ) : null}
          </View>
        )}

        {/* Loading & Errors */}
        {loading && (
          <View style={styles.centerState}>
            <ActivityIndicator size="large" color={theme.accent} />
          </View>
        )}

        {errorMsg && !loading && (
          <View
            style={[
              styles.emptyBox,
              { backgroundColor: theme.surface, borderColor: theme.danger },
            ]}
          >
            <Ionicons name="warning-outline" size={28} color={theme.danger} />
            <Text style={[styles.emptyText, { color: theme.text }]}>{errorMsg}</Text>
          </View>
        )}

        {/* Results Grid (Archive, MangaDex, or active Paperback extension) */}
        {(sourceTab === 'archive' ||
          sourceTab === 'mangadex' ||
          (sourceTab === 'paperback' && activePbSource !== null)) &&
          !loading &&
          !errorMsg &&
          (results.length === 0 ? (
            <View
              style={[
                styles.emptyBox,
                { backgroundColor: theme.surface, borderColor: theme.border },
              ]}
            >
              <Text style={[styles.emptyText, { color: theme.textSecondary }]}>
                {t('discover.noResults')}
              </Text>
            </View>
          ) : (
            <View style={styles.grid}>
              {results.map((item) => (
                <SeriesCoverCard
                  key={`${item.sourceType}_${item.sourceId}`}
                  title={item.title}
                  subtitle={item.author || item.publisher}
                  coverUri={item.coverUrl}
                  language={item.language}
                  width={cardWidth}
                  theme={theme}
                  onPress={() => void openSeriesDetail(item)}
                />
              ))}
            </View>
          ))}
      </ScrollView>

      {/* Series Issues Download Modal */}
      <Modal
        visible={selectedSeries !== null}
        animationType="slide"
        transparent
        onRequestClose={() => setSelectedSeries(null)}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: theme.overlay }]}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: theme.surface, borderColor: theme.border },
            ]}
          >
            <View style={styles.modalHeader}>
              <View style={{ flex: 1 }}>
                <Text style={[styles.modalTitle, { color: theme.text }]} numberOfLines={2}>
                  {selectedSeries?.title}
                </Text>
                <Text style={{ color: theme.textSecondary, fontSize: 13 }}>
                  {selectedSeries?.publisher} • {selectedSeries?.language.toUpperCase()}
                </Text>
              </View>
              <Pressable onPress={() => setSelectedSeries(null)} style={{ padding: 6 }}>
                <Ionicons name="close" size={24} color={theme.text} />
              </Pressable>
            </View>

            {selectedSeries?.description ? (
              <Text style={[styles.modalDesc, { color: theme.textSecondary }]} numberOfLines={4}>
                {selectedSeries.description}
              </Text>
            ) : null}

            {seriesIssues.length > 0 && (
              <Pressable
                onPress={handleDownloadAll}
                style={[styles.dlAllBtn, { backgroundColor: theme.accent }]}
              >
                <Ionicons name="cloud-download" size={18} color="#FFF" />
                <Text style={styles.dlAllText}>
                  {t('series.downloadAll')} ({seriesIssues.length})
                </Text>
              </Pressable>
            )}

            {loadingIssues ? (
              <ActivityIndicator size="large" color={theme.accent} style={{ marginVertical: 28 }} />
            ) : (
              <ScrollView style={{ maxHeight: 360 }}>
                {seriesIssues.map((iss) => (
                  <View
                    key={iss.sourceIssueId}
                    style={[styles.issueRow, { borderBottomColor: theme.border }]}
                  >
                    <View style={{ flex: 1 }}>
                      <Text style={{ color: theme.text, fontWeight: '600' }} numberOfLines={1}>
                        {iss.title}
                      </Text>
                      <Text style={{ color: theme.textMuted, fontSize: 12 }}>
                        {iss.fileFormat.toUpperCase()} • {iss.language.toUpperCase()}
                      </Text>
                    </View>
                    <Pressable
                      onPress={() => {
                        if (!selectedSeries) return;
                        enqueueIssue(selectedSeries, iss);
                        Alert.alert(t('app.name'), t('discover.queuedForDownload'));
                      }}
                      style={[styles.dlBtn, { backgroundColor: theme.surfaceElevated }]}
                    >
                      <Ionicons name="download-outline" size={16} color={theme.accent} />
                      <Text style={{ color: theme.text, fontSize: 13, fontWeight: '600' }}>
                        {t('common.download')}
                      </Text>
                    </Pressable>
                  </View>
                ))}
                {seriesIssues.length === 0 && (
                  <Text style={{ color: theme.textMuted, textAlign: 'center', padding: 24 }}>
                    {t('series.noIssues')}
                  </Text>
                )}
              </ScrollView>
            )}
          </View>
        </View>
      </Modal>

      {/* Add OPDS Server Modal */}
      <Modal
        visible={addServerModal}
        animationType="fade"
        transparent
        onRequestClose={() => setAddServerModal(false)}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: theme.overlay }]}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: theme.surface, borderColor: theme.border, gap: 12 },
            ]}
          >
            <Text style={[styles.modalTitle, { color: theme.text }]}>
              {t('discover.addOpdsTitle')}
            </Text>
            <TextInput
              value={newOpdsName}
              onChangeText={setNewOpdsName}
              placeholder={t('discover.opdsNamePlaceholder')}
              placeholderTextColor={theme.textMuted}
              style={[
                styles.modalInput,
                { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
              ]}
            />
            <TextInput
              value={newOpdsUrl}
              onChangeText={setNewOpdsUrl}
              placeholder={t('discover.opdsUrlPlaceholder')}
              placeholderTextColor={theme.textMuted}
              autoCapitalize="none"
              keyboardType="url"
              style={[
                styles.modalInput,
                { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
              ]}
            />
            <TextInput
              value={newOpdsUser}
              onChangeText={setNewOpdsUser}
              placeholder={t('discover.opdsUserPlaceholder')}
              placeholderTextColor={theme.textMuted}
              autoCapitalize="none"
              style={[
                styles.modalInput,
                { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
              ]}
            />
            <TextInput
              value={newOpdsPass}
              onChangeText={setNewOpdsPass}
              placeholder={t('discover.opdsPassPlaceholder')}
              placeholderTextColor={theme.textMuted}
              secureTextEntry
              style={[
                styles.modalInput,
                { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
              ]}
            />
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
              <Pressable
                onPress={() => setAddServerModal(false)}
                style={[styles.secondaryBtn, { borderColor: theme.border }]}
              >
                <Text style={{ color: theme.textSecondary, fontWeight: '600' }}>
                  {t('common.cancel')}
                </Text>
              </Pressable>
              <Pressable
                onPress={() => void handleAddOpdsServer()}
                style={[styles.searchBtn, { backgroundColor: theme.accent }]}
              >
                <Text style={styles.searchBtnText}>{t('common.save')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      {/* Add Paperback Repository Modal */}
      <Modal
        visible={pbRepoModal}
        animationType="fade"
        transparent
        onRequestClose={() => setPbRepoModal(false)}
      >
        <View style={[styles.modalBackdrop, { backgroundColor: theme.overlay }]}>
          <View
            style={[
              styles.modalSheet,
              { backgroundColor: theme.surface, borderColor: theme.border, gap: 12 },
            ]}
          >
            <Text style={[styles.modalTitle, { color: theme.text }]}>
              {t('discover.addPbRepoTitle')}
            </Text>
            <TextInput
              value={newPbRepoUrl}
              onChangeText={setNewPbRepoUrl}
              placeholder={t('discover.pbRepoPlaceholder')}
              placeholderTextColor={theme.textMuted}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              style={[
                styles.modalInput,
                { backgroundColor: theme.bg, borderColor: theme.border, color: theme.text },
              ]}
            />
            <View style={{ flexDirection: 'row', justifyContent: 'flex-end', gap: 10, marginTop: 8 }}>
              <Pressable
                onPress={() => setPbRepoModal(false)}
                style={[styles.secondaryBtn, { borderColor: theme.border }]}
              >
                <Text style={{ color: theme.textSecondary, fontWeight: '600' }}>
                  {t('common.cancel')}
                </Text>
              </Pressable>
              <Pressable
                disabled={addingPbRepo}
                onPress={() => void handleAddPaperbackRepo()}
                style={[styles.searchBtn, { backgroundColor: theme.accent }]}
              >
                {addingPbRepo ? (
                  <ActivityIndicator size="small" color="#FFF" />
                ) : (
                  <Text style={styles.searchBtnText}>{t('common.save')}</Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  scrollContent: { padding: 24, paddingBottom: 48 },
  pageTitle: { fontSize: 28, fontWeight: '800', letterSpacing: -0.5, marginBottom: 16 },
  sourceBar: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginBottom: 18 },
  sourcePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  sourcePillText: { fontSize: 13, fontWeight: '700' },
  searchSection: { gap: 10, marginBottom: 22 },
  searchRow: { flexDirection: 'row', gap: 10 },
  searchBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 14,
    height: 44,
  },
  searchInput: { flex: 1, fontSize: 15 },
  searchBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    height: 44,
    borderRadius: RADII.md,
    justifyContent: 'center',
  },
  searchBtnText: { color: '#FFF', fontWeight: '700', fontSize: 14 },
  langRow: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 8 },
  langLabel: { fontSize: 13, fontWeight: '600' },
  langChip: {
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: RADII.pill,
    borderWidth: 1,
  },
  langChipText: { fontSize: 12, fontWeight: '700' },
  czechHint: { fontSize: 12, fontStyle: 'italic' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 18 },
  centerState: { paddingVertical: 48, alignItems: 'center' },
  emptyBox: {
    borderWidth: 1,
    borderRadius: RADII.lg,
    padding: 28,
    alignItems: 'center',
    gap: 10,
  },
  emptyText: { fontSize: 14, textAlign: 'center', maxWidth: 460 },
  opdsSection: { gap: 14, marginBottom: 20 },
  opdsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  sectionTitle: { fontSize: 18, fontWeight: '700' },
  serverRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 14,
  },
  pbRepoCard: {
    borderWidth: 1,
    borderRadius: RADII.md,
    padding: 14,
  },
  pbSourceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: 10,
    borderTopWidth: 1,
  },
  serverName: { fontSize: 15, fontWeight: '700' },
  serverUrl: { fontSize: 12, marginTop: 2 },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 14,
    height: 44,
    borderRadius: RADII.md,
    borderWidth: 1,
    justifyContent: 'center',
  },
  dlBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: RADII.pill,
  },
  dlBtnText: { color: '#FFF', fontSize: 13, fontWeight: '700' },
  modalBackdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  modalSheet: {
    width: '100%',
    maxWidth: 560,
    borderRadius: RADII.xl,
    borderWidth: 1,
    padding: 22,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    marginBottom: 10,
  },
  modalTitle: { fontSize: 20, fontWeight: '800' },
  modalDesc: { fontSize: 13, lineHeight: 19, marginBottom: 14 },
  dlAllBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: RADII.md,
    marginBottom: 14,
  },
  dlAllText: { color: '#FFF', fontSize: 14, fontWeight: '700' },
  issueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    borderBottomWidth: 1,
  },
  modalInput: {
    borderWidth: 1,
    borderRadius: RADII.md,
    paddingHorizontal: 14,
    height: 44,
    fontSize: 14,
  },
});
