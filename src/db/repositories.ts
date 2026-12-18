import {
  AnnotationStroke,
  Bookmark,
  ComicFileFormat,
  ComicLanguage,
  DownloadStatus,
  Issue,
  OpdsSourceConfig,
  PageAnnotation,
  PaperbackRepoConfig,
  ReadingDirection,
  ReadingStatsSummary,
  Series,
  SeriesWithStats,
  SourceType,
} from '@/types/models';
import { generateId, getDatabase } from './database';
import type { InstalledPaperbackSource, PaperbackStateAdapter } from '@/services/paperback/runtime';

// --- Row Mappers ---

interface SeriesRow {
  id: string;
  title: string;
  sort_title: string;
  publisher: string | null;
  author: string | null;
  description: string | null;
  language: ComicLanguage;
  reading_direction: ReadingDirection;
  cover_path: string | null;
  source_type: SourceType;
  source_id: string | null;
  created_at: number;
  updated_at: number;
  issue_count?: number;
  downloaded_count?: number;
  read_count?: number;
  last_read_at?: number | null;
  total_size_bytes?: number;
}

interface IssueRow {
  id: string;
  series_id: string;
  title: string;
  issue_number: number | null;
  volume: string | null;
  page_count: number;
  current_page: number;
  is_read: number;
  download_status: DownloadStatus;
  local_dir: string | null;
  file_format: ComicFileFormat;
  file_size_bytes: number;
  source_url: string | null;
  source_issue_id: string | null;
  comic_info_json: string | null;
  cover_path: string | null;
  last_read_at: number | null;
  created_at: number;
}

function mapSeries(row: SeriesRow): Series {
  return {
    id: row.id,
    title: row.title,
    sortTitle: row.sort_title,
    publisher: row.publisher,
    author: row.author,
    description: row.description,
    language: row.language,
    readingDirection: row.reading_direction,
    coverPath: row.cover_path,
    sourceType: row.source_type,
    sourceId: row.source_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapSeriesWithStats(row: SeriesRow): SeriesWithStats {
  return {
    ...mapSeries(row),
    issueCount: Number(row.issue_count ?? 0),
    downloadedCount: Number(row.downloaded_count ?? 0),
    readCount: Number(row.read_count ?? 0),
    lastReadAt: row.last_read_at ?? null,
    totalSizeBytes: Number(row.total_size_bytes ?? 0),
  };
}

function mapIssue(row: IssueRow): Issue {
  return {
    id: row.id,
    seriesId: row.series_id,
    title: row.title,
    issueNumber: row.issue_number,
    volume: row.volume,
    pageCount: row.page_count,
    currentPage: row.current_page,
    isRead: row.is_read === 1,
    downloadStatus: row.download_status,
    localDir: row.local_dir,
    fileFormat: row.file_format,
    fileSizeBytes: row.file_size_bytes,
    sourceUrl: row.source_url,
    sourceIssueId: row.source_issue_id,
    comicInfoJson: row.comic_info_json,
    coverPath: row.cover_path,
    lastReadAt: row.last_read_at,
    createdAt: row.created_at,
  };
}

// --- Series Repository ---

export async function listSeriesWithStats(): Promise<SeriesWithStats[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<SeriesRow>(`
    SELECT
      s.*,
      COUNT(i.id) AS issue_count,
      SUM(CASE WHEN i.download_status = 'downloaded' THEN 1 ELSE 0 END) AS downloaded_count,
      SUM(CASE WHEN i.is_read = 1 THEN 1 ELSE 0 END) AS read_count,
      MAX(i.last_read_at) AS last_read_at,
      COALESCE(SUM(i.file_size_bytes), 0) AS total_size_bytes
    FROM series s
    LEFT JOIN issues i ON i.series_id = s.id
    GROUP BY s.id
    ORDER BY COALESCE(MAX(i.last_read_at), s.updated_at) DESC
  `);
  return rows.map(mapSeriesWithStats);
}

export async function getSeriesById(seriesId: string): Promise<SeriesWithStats | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<SeriesRow>(
    `
    SELECT
      s.*,
      COUNT(i.id) AS issue_count,
      SUM(CASE WHEN i.download_status = 'downloaded' THEN 1 ELSE 0 END) AS downloaded_count,
      SUM(CASE WHEN i.is_read = 1 THEN 1 ELSE 0 END) AS read_count,
      MAX(i.last_read_at) AS last_read_at,
      COALESCE(SUM(i.file_size_bytes), 0) AS total_size_bytes
    FROM series s
    LEFT JOIN issues i ON i.series_id = s.id
    WHERE s.id = ?
    GROUP BY s.id
  `,
    seriesId
  );
  return row ? mapSeriesWithStats(row) : null;
}

export async function findOrCreateSeries(input: {
  title: string;
  publisher?: string | null;
  author?: string | null;
  description?: string | null;
  language?: ComicLanguage;
  readingDirection?: ReadingDirection;
  coverPath?: string | null;
  sourceType: SourceType;
  sourceId?: string | null;
}): Promise<Series> {
  const db = await getDatabase();
  const cleanTitle = input.title.trim() || 'Untitled Series';
  const sortTitle = cleanTitle.replace(/^(the|a|an)\s+/i, '').toLowerCase();

  if (input.sourceId) {
    const existingBySource = await db.getFirstAsync<SeriesRow>(
      'SELECT * FROM series WHERE source_type = ? AND source_id = ?',
      input.sourceType,
      input.sourceId
    );
    if (existingBySource) {
      if (input.coverPath && !existingBySource.cover_path) {
        await db.runAsync(
          'UPDATE series SET cover_path = ?, updated_at = ? WHERE id = ?',
          input.coverPath,
          Date.now(),
          existingBySource.id
        );
        existingBySource.cover_path = input.coverPath;
      }
      return mapSeries(existingBySource);
    }
  }

  const existingByTitle = await db.getFirstAsync<SeriesRow>(
    'SELECT * FROM series WHERE LOWER(title) = LOWER(?) AND source_type = ?',
    cleanTitle,
    input.sourceType
  );
  if (existingByTitle) {
    const now = Date.now();
    await db.runAsync(
      `UPDATE series
       SET updated_at = ?,
           cover_path = COALESCE(cover_path, ?),
           publisher = COALESCE(publisher, ?),
           author = COALESCE(author, ?),
           description = COALESCE(description, ?)
       WHERE id = ?`,
      now,
      input.coverPath ?? null,
      input.publisher ?? null,
      input.author ?? null,
      input.description ?? null,
      existingByTitle.id
    );
    return {
      ...mapSeries(existingByTitle),
      coverPath: existingByTitle.cover_path ?? input.coverPath ?? null,
      updatedAt: now,
    };
  }

  const now = Date.now();
  const id = generateId('ser');
  const language: ComicLanguage = input.language ?? 'en';
  const direction: ReadingDirection = input.readingDirection ?? 'ltr';

  await db.runAsync(
    `INSERT INTO series (
      id, title, sort_title, publisher, author, description,
      language, reading_direction, cover_path, source_type, source_id,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    cleanTitle,
    sortTitle,
    input.publisher ?? null,
    input.author ?? null,
    input.description ?? null,
    language,
    direction,
    input.coverPath ?? null,
    input.sourceType,
    input.sourceId ?? null,
    now,
    now
  );

  return {
    id,
    title: cleanTitle,
    sortTitle,
    publisher: input.publisher ?? null,
    author: input.author ?? null,
    description: input.description ?? null,
    language,
    readingDirection: direction,
    coverPath: input.coverPath ?? null,
    sourceType: input.sourceType,
    sourceId: input.sourceId ?? null,
    createdAt: now,
    updatedAt: now,
  };
}

export async function updateSeriesReadingDirection(
  seriesId: string,
  readingDirection: ReadingDirection
): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    'UPDATE series SET reading_direction = ?, updated_at = ? WHERE id = ?',
    readingDirection,
    Date.now(),
    seriesId
  );
}

export async function updateSeriesCover(seriesId: string, coverPath: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    'UPDATE series SET cover_path = ?, updated_at = ? WHERE id = ?',
    coverPath,
    Date.now(),
    seriesId
  );
}

export async function deleteSeriesRecord(seriesId: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM series WHERE id = ?', seriesId);
}

// --- Issue Repository ---

export async function listIssuesBySeries(seriesId: string): Promise<Issue[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<IssueRow>(
    `SELECT * FROM issues
     WHERE series_id = ?
     ORDER BY
       CASE WHEN issue_number IS NULL THEN 1 ELSE 0 END,
       issue_number ASC,
       title ASC`,
    seriesId
  );
  return rows.map(mapIssue);
}

export async function listContinueReading(limit = 10): Promise<(Issue & { seriesTitle: string; seriesLanguage: ComicLanguage })[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<IssueRow & { series_title: string; series_language: ComicLanguage }>(
    `SELECT i.*, s.title AS series_title, s.language AS series_language
     FROM issues i
     INNER JOIN series s ON s.id = i.series_id
     WHERE i.download_status = 'downloaded' AND i.last_read_at IS NOT NULL
     ORDER BY i.last_read_at DESC
     LIMIT ?`,
    limit
  );
  return rows.map((row) => ({
    ...mapIssue(row),
    seriesTitle: row.series_title,
    seriesLanguage: row.series_language,
  }));
}

export async function getIssueById(issueId: string): Promise<Issue | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<IssueRow>('SELECT * FROM issues WHERE id = ?', issueId);
  return row ? mapIssue(row) : null;
}

export async function createOrUpdateIssue(input: {
  id?: string;
  seriesId: string;
  title: string;
  issueNumber?: number | null;
  volume?: string | null;
  pageCount?: number;
  downloadStatus?: DownloadStatus;
  localDir?: string | null;
  fileFormat?: ComicFileFormat;
  fileSizeBytes?: number;
  sourceUrl?: string | null;
  sourceIssueId?: string | null;
  comicInfoJson?: string | null;
  coverPath?: string | null;
}): Promise<Issue> {
  const db = await getDatabase();
  const now = Date.now();

  if (input.sourceIssueId) {
    const existing = await db.getFirstAsync<IssueRow>(
      'SELECT * FROM issues WHERE series_id = ? AND source_issue_id = ?',
      input.seriesId,
      input.sourceIssueId
    );
    if (existing) {
      await db.runAsync(
        `UPDATE issues SET
          title = ?,
          issue_number = COALESCE(?, issue_number),
          volume = COALESCE(?, volume),
          page_count = CASE WHEN ? > 0 THEN ? ELSE page_count END,
          download_status = COALESCE(?, download_status),
          local_dir = COALESCE(?, local_dir),
          file_format = COALESCE(?, file_format),
          file_size_bytes = CASE WHEN ? > 0 THEN ? ELSE file_size_bytes END,
          source_url = COALESCE(?, source_url),
          comic_info_json = COALESCE(?, comic_info_json),
          cover_path = COALESCE(?, cover_path)
        WHERE id = ?`,
        input.title,
        input.issueNumber ?? null,
        input.volume ?? null,
        input.pageCount ?? 0,
        input.pageCount ?? 0,
        input.downloadStatus ?? null,
        input.localDir ?? null,
        input.fileFormat ?? null,
        input.fileSizeBytes ?? 0,
        input.fileSizeBytes ?? 0,
        input.sourceUrl ?? null,
        input.comicInfoJson ?? null,
        input.coverPath ?? null,
        existing.id
      );
      const updated = await getIssueById(existing.id);
      if (updated) return updated;
    }
  }

  const id = input.id ?? generateId('iss');
  await db.runAsync(
    `INSERT INTO issues (
      id, series_id, title, issue_number, volume, page_count, current_page,
      is_read, download_status, local_dir, file_format, file_size_bytes,
      source_url, source_issue_id, comic_info_json, cover_path, last_read_at, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?)`,
    id,
    input.seriesId,
    input.title,
    input.issueNumber ?? null,
    input.volume ?? null,
    input.pageCount ?? 0,
    input.downloadStatus ?? 'remote',
    input.localDir ?? null,
    input.fileFormat ?? 'cbz',
    input.fileSizeBytes ?? 0,
    input.sourceUrl ?? null,
    input.sourceIssueId ?? null,
    input.comicInfoJson ?? null,
    input.coverPath ?? null,
    now
  );

  await db.runAsync('UPDATE series SET updated_at = ? WHERE id = ?', now, input.seriesId);

  const created = await getIssueById(id);
  if (!created) throw new Error('Failed to create issue');
  return created;
}

export async function updateIssueProgress(
  issueId: string,
  currentPage: number,
  pageCount: number
): Promise<void> {
  const db = await getDatabase();
  const now = Date.now();
  const isRead = pageCount > 0 && currentPage >= pageCount - 1 ? 1 : 0;
  await db.runAsync(
    `UPDATE issues
     SET current_page = ?, is_read = CASE WHEN is_read = 1 THEN 1 ELSE ? END, last_read_at = ?
     WHERE id = ?`,
    currentPage,
    isRead,
    now,
    issueId
  );
}

export async function markSeriesAllRead(seriesId: string): Promise<void> {
  const db = await getDatabase();
  const now = Date.now();
  await db.runAsync(
    `UPDATE issues SET is_read = 1, last_read_at = COALESCE(last_read_at, ?) WHERE series_id = ?`,
    now,
    seriesId
  );
}

export async function updateIssueDownloadState(
  issueId: string,
  status: DownloadStatus,
  localDir?: string | null,
  pageCount?: number,
  fileSizeBytes?: number,
  coverPath?: string | null
): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `UPDATE issues
     SET download_status = ?,
         local_dir = COALESCE(?, local_dir),
         page_count = CASE WHEN ? IS NOT NULL THEN ? ELSE page_count END,
         file_size_bytes = CASE WHEN ? IS NOT NULL THEN ? ELSE file_size_bytes END,
         cover_path = COALESCE(?, cover_path)
     WHERE id = ?`,
    status,
    localDir ?? null,
    pageCount ?? null,
    pageCount ?? 0,
    fileSizeBytes ?? null,
    fileSizeBytes ?? 0,
    coverPath ?? null,
    issueId
  );
}

export async function clearIssueLocalFilesRecord(issueId: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync(
    `UPDATE issues SET download_status = 'remote', local_dir = NULL, file_size_bytes = 0 WHERE id = ?`,
    issueId
  );
}

export async function listDownloadedIssues(): Promise<(Issue & { seriesTitle: string })[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<IssueRow & { series_title: string }>(
    `SELECT i.*, s.title AS series_title
     FROM issues i
     INNER JOIN series s ON s.id = i.series_id
     WHERE i.download_status = 'downloaded'
     ORDER BY i.created_at DESC`
  );
  return rows.map((r) => ({ ...mapIssue(r), seriesTitle: r.series_title }));
}

// --- Bookmarks ---

export async function listBookmarks(issueId: string): Promise<Bookmark[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    id: string;
    issue_id: string;
    page_index: number;
    label: string | null;
    created_at: number;
  }>('SELECT * FROM bookmarks WHERE issue_id = ? ORDER BY page_index ASC', issueId);
  return rows.map((r) => ({
    id: r.id,
    issueId: r.issue_id,
    pageIndex: r.page_index,
    label: r.label,
    createdAt: r.created_at,
  }));
}

export async function toggleBookmark(
  issueId: string,
  pageIndex: number,
  label?: string
): Promise<boolean> {
  const db = await getDatabase();
  const existing = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM bookmarks WHERE issue_id = ? AND page_index = ?',
    issueId,
    pageIndex
  );
  if (existing) {
    await db.runAsync('DELETE FROM bookmarks WHERE id = ?', existing.id);
    return false;
  }
  await db.runAsync(
    'INSERT INTO bookmarks (id, issue_id, page_index, label, created_at) VALUES (?, ?, ?, ?, ?)',
    generateId('bm'),
    issueId,
    pageIndex,
    label ?? null,
    Date.now()
  );
  return true;
}

// --- Apple Pencil Annotations ---

export async function getPageAnnotation(
  issueId: string,
  pageIndex: number
): Promise<PageAnnotation | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<{
    id: string;
    issue_id: string;
    page_index: number;
    strokes_json: string;
    updated_at: number;
  }>('SELECT * FROM annotations WHERE issue_id = ? AND page_index = ?', issueId, pageIndex);
  if (!row) return null;
  let strokes: AnnotationStroke[] = [];
  try {
    strokes = JSON.parse(row.strokes_json) as AnnotationStroke[];
  } catch {
    strokes = [];
  }
  return {
    id: row.id,
    issueId: row.issue_id,
    pageIndex: row.page_index,
    strokes,
    updatedAt: row.updated_at,
  };
}

export async function savePageAnnotation(
  issueId: string,
  pageIndex: number,
  strokes: AnnotationStroke[]
): Promise<void> {
  const db = await getDatabase();
  if (strokes.length === 0) {
    await db.runAsync(
      'DELETE FROM annotations WHERE issue_id = ? AND page_index = ?',
      issueId,
      pageIndex
    );
    return;
  }
  const now = Date.now();
  const existing = await db.getFirstAsync<{ id: string }>(
    'SELECT id FROM annotations WHERE issue_id = ? AND page_index = ?',
    issueId,
    pageIndex
  );
  const json = JSON.stringify(strokes);
  if (existing) {
    await db.runAsync(
      'UPDATE annotations SET strokes_json = ?, updated_at = ? WHERE id = ?',
      json,
      now,
      existing.id
    );
  } else {
    await db.runAsync(
      'INSERT INTO annotations (id, issue_id, page_index, strokes_json, updated_at) VALUES (?, ?, ?, ?, ?)',
      generateId('ann'),
      issueId,
      pageIndex,
      json,
      now
    );
  }
}

// --- OPDS Sources ---

export async function listOpdsSources(): Promise<OpdsSourceConfig[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    id: string;
    name: string;
    url: string;
    username: string | null;
    password: string | null;
    created_at: number;
  }>('SELECT * FROM opds_sources ORDER BY created_at DESC');
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    url: r.url,
    username: r.username,
    password: r.password,
    createdAt: r.created_at,
  }));
}

export async function addOpdsSource(input: {
  name: string;
  url: string;
  username?: string | null;
  password?: string | null;
}): Promise<OpdsSourceConfig> {
  const db = await getDatabase();
  const id = generateId('opds');
  const now = Date.now();
  await db.runAsync(
    'INSERT INTO opds_sources (id, name, url, username, password, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    id,
    input.name.trim(),
    input.url.trim(),
    input.username?.trim() || null,
    input.password || null,
    now
  );
  return {
    id,
    name: input.name.trim(),
    url: input.url.trim(),
    username: input.username?.trim() || null,
    password: input.password || null,
    createdAt: now,
  };
}

export async function deleteOpdsSource(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM opds_sources WHERE id = ?', id);
}

// --- Paperback Repositories & Installed Extensions ---

export async function listPaperbackRepos(): Promise<PaperbackRepoConfig[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<{
    id: string;
    name: string;
    base_url: string;
    created_at: number;
  }>('SELECT * FROM paperback_repos ORDER BY created_at DESC');
  return rows.map((r) => ({
    id: r.id,
    name: r.name,
    baseUrl: r.base_url,
    createdAt: r.created_at,
  }));
}

export async function addPaperbackRepo(name: string, baseUrl: string): Promise<PaperbackRepoConfig> {
  const db = await getDatabase();
  const normalizedUrl = baseUrl.trim().replace(/\/+$/, '');
  const existing = await db.getFirstAsync<{
    id: string;
    name: string;
    base_url: string;
    created_at: number;
  }>('SELECT * FROM paperback_repos WHERE base_url = ?', normalizedUrl);
  if (existing) {
    return {
      id: existing.id,
      name: existing.name,
      baseUrl: existing.base_url,
      createdAt: existing.created_at,
    };
  }
  const id = generateId('pbrepo');
  const now = Date.now();
  await db.runAsync(
    'INSERT INTO paperback_repos (id, name, base_url, created_at) VALUES (?, ?, ?, ?)',
    id,
    name.trim() || normalizedUrl,
    normalizedUrl,
    now
  );
  return { id, name: name.trim() || normalizedUrl, baseUrl: normalizedUrl, createdAt: now };
}

export async function deletePaperbackRepo(repoId: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM paperback_repos WHERE id = ?', repoId);
}

interface PaperbackSourceRow {
  id: string;
  repo_id: string;
  source_id: string;
  name: string;
  version: string;
  icon_url: string | null;
  author: string | null;
  description: string | null;
  website_base_url: string | null;
  source_js: string;
  installed_at: number;
}

function mapPaperbackSource(r: PaperbackSourceRow): InstalledPaperbackSource {
  return {
    id: r.id,
    repoId: r.repo_id,
    sourceId: r.source_id,
    name: r.name,
    version: r.version,
    iconUrl: r.icon_url,
    author: r.author,
    description: r.description,
    websiteBaseURL: r.website_base_url,
    sourceJs: r.source_js,
    installedAt: r.installed_at,
  };
}

export async function listInstalledPaperbackSources(): Promise<InstalledPaperbackSource[]> {
  const db = await getDatabase();
  const rows = await db.getAllAsync<PaperbackSourceRow>(
    'SELECT * FROM paperback_sources ORDER BY name ASC'
  );
  return rows.map(mapPaperbackSource);
}

export async function getInstalledPaperbackSourceById(
  id: string
): Promise<InstalledPaperbackSource | null> {
  const db = await getDatabase();
  const row = await db.getFirstAsync<PaperbackSourceRow>(
    'SELECT * FROM paperback_sources WHERE id = ?',
    id
  );
  return row ? mapPaperbackSource(row) : null;
}

export async function saveInstalledPaperbackSource(input: {
  repoId: string;
  sourceId: string;
  name: string;
  version: string;
  iconUrl: string | null;
  author: string | null;
  description: string | null;
  websiteBaseURL: string | null;
  sourceJs: string;
}): Promise<InstalledPaperbackSource> {
  const db = await getDatabase();
  const now = Date.now();
  const existing = await db.getFirstAsync<PaperbackSourceRow>(
    'SELECT * FROM paperback_sources WHERE repo_id = ? AND source_id = ?',
    input.repoId,
    input.sourceId
  );

  if (existing) {
    await db.runAsync(
      `UPDATE paperback_sources
       SET name = ?, version = ?, icon_url = ?, author = ?, description = ?,
           website_base_url = ?, source_js = ?, installed_at = ?
       WHERE id = ?`,
      input.name,
      input.version,
      input.iconUrl,
      input.author,
      input.description,
      input.websiteBaseURL,
      input.sourceJs,
      now,
      existing.id
    );
    return {
      ...mapPaperbackSource(existing),
      ...input,
      installedAt: now,
    };
  }

  const id = generateId('pbsrc');
  await db.runAsync(
    `INSERT INTO paperback_sources (
      id, repo_id, source_id, name, version, icon_url, author,
      description, website_base_url, source_js, installed_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    id,
    input.repoId,
    input.sourceId,
    input.name,
    input.version,
    input.iconUrl,
    input.author,
    input.description,
    input.websiteBaseURL,
    input.sourceJs,
    now
  );

  return {
    id,
    ...input,
    installedAt: now,
  };
}

export async function uninstallPaperbackSource(id: string): Promise<void> {
  const db = await getDatabase();
  await db.runAsync('DELETE FROM paperback_sources WHERE id = ?', id);
}

export function createSqlitePaperbackStateAdapter(sourceKey: string): PaperbackStateAdapter {
  return {
    async get(key: string) {
      const db = await getDatabase();
      const row = await db.getFirstAsync<{ value_json: string }>(
        'SELECT value_json FROM paperback_source_state WHERE source_key = ? AND state_key = ?',
        sourceKey,
        key
      );
      if (!row) return undefined;
      try {
        return JSON.parse(row.value_json);
      } catch {
        return row.value_json;
      }
    },
    async set(key: string, value: unknown) {
      const db = await getDatabase();
      await db.runAsync(
        'INSERT OR REPLACE INTO paperback_source_state (source_key, state_key, value_json) VALUES (?, ?, ?)',
        sourceKey,
        key,
        JSON.stringify(value ?? null)
      );
    },
  };
}

// --- Reading Statistics ---

export async function recordReadingSession(input: {
  issueId: string;
  seriesId: string;
  startedAt: number;
  durationSeconds: number;
  pagesTurned: number;
  language: ComicLanguage;
}): Promise<void> {
  if (input.durationSeconds < 3 && input.pagesTurned <= 0) return;
  const db = await getDatabase();
  await db.runAsync(
    `INSERT INTO reading_sessions (id, issue_id, series_id, started_at, duration_seconds, pages_turned, language)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    generateId('ses'),
    input.issueId,
    input.seriesId,
    input.startedAt,
    Math.max(1, Math.round(input.durationSeconds)),
    Math.max(0, input.pagesTurned),
    input.language
  );
}

export function computeStreakDays(timestamps: number[], nowMs = Date.now()): number {
  if (timestamps.length === 0) return 0;
  const dayKey = (ms: number) => {
    const d = new Date(ms);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  };
  const uniqueDays = new Set(timestamps.map(dayKey));
  let streak = 0;
  const cursor = new Date(nowMs);
  // Allow streak if read today or yesterday
  if (!uniqueDays.has(dayKey(cursor.getTime()))) {
    cursor.setDate(cursor.getDate() - 1);
    if (!uniqueDays.has(dayKey(cursor.getTime()))) return 0;
  }
  while (uniqueDays.has(dayKey(cursor.getTime()))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export async function getReadingStatsSummary(): Promise<ReadingStatsSummary> {
  const db = await getDatabase();

  const totals = await db.getFirstAsync<{ total_duration: number; total_pages: number }>(
    'SELECT COALESCE(SUM(duration_seconds), 0) AS total_duration, COALESCE(SUM(pages_turned), 0) AS total_pages FROM reading_sessions'
  );
  const completed = await db.getFirstAsync<{ cnt: number }>(
    'SELECT COUNT(*) AS cnt FROM issues WHERE is_read = 1'
  );
  const langRows = await db.getAllAsync<{
    language: ComicLanguage;
    duration_seconds: number;
    pages_turned: number;
  }>(
    `SELECT language, COALESCE(SUM(duration_seconds), 0) AS duration_seconds, COALESCE(SUM(pages_turned), 0) AS pages_turned
     FROM reading_sessions
     GROUP BY language`
  );
  const allTimestamps = await db.getAllAsync<{ started_at: number }>(
    'SELECT started_at FROM reading_sessions ORDER BY started_at DESC LIMIT 365'
  );
  const recentRows = await db.getAllAsync<{
    id: string;
    issue_id: string;
    series_id: string;
    started_at: number;
    duration_seconds: number;
    pages_turned: number;
    language: ComicLanguage;
    issue_title: string;
    series_title: string;
  }>(
    `SELECT rs.*, i.title AS issue_title, s.title AS series_title
     FROM reading_sessions rs
     INNER JOIN issues i ON i.id = rs.issue_id
     INNER JOIN series s ON s.id = rs.series_id
     ORDER BY rs.started_at DESC
     LIMIT 15`
  );

  const byLanguage: Record<ComicLanguage, { durationSeconds: number; pagesRead: number }> = {
    en: { durationSeconds: 0, pagesRead: 0 },
    cs: { durationSeconds: 0, pagesRead: 0 },
    other: { durationSeconds: 0, pagesRead: 0 },
  };
  for (const row of langRows) {
    const key: ComicLanguage = row.language === 'cs' || row.language === 'en' ? row.language : 'other';
    byLanguage[key].durationSeconds += Number(row.duration_seconds ?? 0);
    byLanguage[key].pagesRead += Number(row.pages_turned ?? 0);
  }

  return {
    totalDurationSeconds: Number(totals?.total_duration ?? 0),
    totalPagesRead: Number(totals?.total_pages ?? 0),
    issuesCompleted: Number(completed?.cnt ?? 0),
    currentStreakDays: computeStreakDays(allTimestamps.map((t) => t.started_at)),
    byLanguage,
    recentSessions: recentRows.map((r) => ({
      id: r.id,
      issueId: r.issue_id,
      seriesId: r.series_id,
      startedAt: r.started_at,
      durationSeconds: r.duration_seconds,
      pagesTurned: r.pages_turned,
      language: r.language,
      issueTitle: r.issue_title,
      seriesTitle: r.series_title,
    })),
  };
}
