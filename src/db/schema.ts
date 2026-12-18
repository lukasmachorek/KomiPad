export const SCHEMA_VERSION = 1;

export const INITIAL_SCHEMA_SQL = `
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS meta (
  key TEXT PRIMARY KEY NOT NULL,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS series (
  id TEXT PRIMARY KEY NOT NULL,
  title TEXT NOT NULL,
  sort_title TEXT NOT NULL,
  publisher TEXT,
  author TEXT,
  description TEXT,
  language TEXT NOT NULL DEFAULT 'en',
  reading_direction TEXT NOT NULL DEFAULT 'ltr',
  cover_path TEXT,
  source_type TEXT NOT NULL DEFAULT 'local',
  source_id TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_series_sort ON series(sort_title);
CREATE INDEX IF NOT EXISTS idx_series_source ON series(source_type, source_id);

CREATE TABLE IF NOT EXISTS issues (
  id TEXT PRIMARY KEY NOT NULL,
  series_id TEXT NOT NULL,
  title TEXT NOT NULL,
  issue_number REAL,
  volume TEXT,
  page_count INTEGER NOT NULL DEFAULT 0,
  current_page INTEGER NOT NULL DEFAULT 0,
  is_read INTEGER NOT NULL DEFAULT 0,
  download_status TEXT NOT NULL DEFAULT 'remote',
  local_dir TEXT,
  file_format TEXT NOT NULL DEFAULT 'cbz',
  file_size_bytes INTEGER NOT NULL DEFAULT 0,
  source_url TEXT,
  source_issue_id TEXT,
  comic_info_json TEXT,
  cover_path TEXT,
  last_read_at INTEGER,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (series_id) REFERENCES series(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_issues_series ON issues(series_id, issue_number);
CREATE INDEX IF NOT EXISTS idx_issues_last_read ON issues(last_read_at DESC);

CREATE TABLE IF NOT EXISTS bookmarks (
  id TEXT PRIMARY KEY NOT NULL,
  issue_id TEXT NOT NULL,
  page_index INTEGER NOT NULL,
  label TEXT,
  created_at INTEGER NOT NULL,
  FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_bookmarks_unique ON bookmarks(issue_id, page_index);

CREATE TABLE IF NOT EXISTS annotations (
  id TEXT PRIMARY KEY NOT NULL,
  issue_id TEXT NOT NULL,
  page_index INTEGER NOT NULL,
  strokes_json TEXT NOT NULL,
  updated_at INTEGER NOT NULL,
  FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_annotations_unique ON annotations(issue_id, page_index);

CREATE TABLE IF NOT EXISTS opds_sources (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  url TEXT NOT NULL,
  username TEXT,
  password TEXT,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS paperback_repos (
  id TEXT PRIMARY KEY NOT NULL,
  name TEXT NOT NULL,
  base_url TEXT NOT NULL UNIQUE,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS paperback_sources (
  id TEXT PRIMARY KEY NOT NULL,
  repo_id TEXT NOT NULL,
  source_id TEXT NOT NULL,
  name TEXT NOT NULL,
  version TEXT NOT NULL,
  icon_url TEXT,
  author TEXT,
  description TEXT,
  website_base_url TEXT,
  source_js TEXT NOT NULL,
  installed_at INTEGER NOT NULL,
  FOREIGN KEY (repo_id) REFERENCES paperback_repos(id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_pb_sources_unique ON paperback_sources(repo_id, source_id);

CREATE TABLE IF NOT EXISTS paperback_source_state (
  source_key TEXT NOT NULL,
  state_key TEXT NOT NULL,
  value_json TEXT NOT NULL,
  PRIMARY KEY (source_key, state_key)
);

CREATE TABLE IF NOT EXISTS reading_sessions (
  id TEXT PRIMARY KEY NOT NULL,
  issue_id TEXT NOT NULL,
  series_id TEXT NOT NULL,
  started_at INTEGER NOT NULL,
  duration_seconds INTEGER NOT NULL DEFAULT 0,
  pages_turned INTEGER NOT NULL DEFAULT 0,
  language TEXT NOT NULL DEFAULT 'en',
  FOREIGN KEY (issue_id) REFERENCES issues(id) ON DELETE CASCADE,
  FOREIGN KEY (series_id) REFERENCES series(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_sessions_started ON reading_sessions(started_at DESC);
`;
