export type ReadingDirection = 'ltr' | 'rtl' | 'vertical';
export type ComicLanguage = 'en' | 'cs' | 'other';
export type ComicFileFormat = 'cbz' | 'cbr' | 'pdf' | 'images';
export type SourceType = 'local' | 'archive' | 'mangadex' | 'opds' | 'paperback';
export type DownloadStatus = 'remote' | 'queued' | 'downloading' | 'paused' | 'downloaded' | 'failed';
export type ReaderMode = 'single' | 'spread' | 'guided' | 'vertical';
export type VisualFilter = 'normal' | 'night' | 'sepia' | 'contrast' | 'invert';

export interface Series {
  id: string;
  title: string;
  sortTitle: string;
  publisher: string | null;
  author: string | null;
  description: string | null;
  language: ComicLanguage;
  readingDirection: ReadingDirection;
  coverPath: string | null;
  sourceType: SourceType;
  sourceId: string | null;
  createdAt: number;
  updatedAt: number;
}

export interface SeriesWithStats extends Series {
  issueCount: number;
  downloadedCount: number;
  readCount: number;
  lastReadAt: number | null;
  totalSizeBytes: number;
}

export interface ComicInfoMetadata {
  title?: string;
  series?: string;
  number?: number;
  volume?: string;
  summary?: string;
  writer?: string;
  penciller?: string;
  publisher?: string;
  year?: number;
  languageISO?: string;
  manga?: 'Yes' | 'No' | 'YesAndRightToLeft';
  pageCount?: number;
}

export interface Issue {
  id: string;
  seriesId: string;
  title: string;
  issueNumber: number | null;
  volume: string | null;
  pageCount: number;
  currentPage: number;
  isRead: boolean;
  downloadStatus: DownloadStatus;
  localDir: string | null;
  fileFormat: ComicFileFormat;
  fileSizeBytes: number;
  sourceUrl: string | null;
  sourceIssueId: string | null;
  comicInfoJson: string | null;
  coverPath: string | null;
  lastReadAt: number | null;
  createdAt: number;
}

export interface Bookmark {
  id: string;
  issueId: string;
  pageIndex: number;
  label: string | null;
  createdAt: number;
}

export type PencilTool = 'pen' | 'highlighter' | 'eraser';

export interface NormalizedPoint {
  x: number; // 0..1 relative to page width
  y: number; // 0..1 relative to page height
  pressure?: number; // 0..1 Apple Pencil force
}

export interface AnnotationStroke {
  id: string;
  tool: Exclude<PencilTool, 'eraser'>;
  color: string;
  width: number; // relative to page width (e.g. 0.004)
  opacity: number;
  points: NormalizedPoint[];
}

export interface PageAnnotation {
  id: string;
  issueId: string;
  pageIndex: number;
  strokes: AnnotationStroke[];
  updatedAt: number;
}

export interface OpdsSourceConfig {
  id: string;
  name: string;
  url: string;
  username: string | null;
  password: string | null;
  createdAt: number;
}

export interface PaperbackRepoConfig {
  id: string;
  name: string;
  baseUrl: string;
  createdAt: number;
}

export interface ReadingSession {
  id: string;
  issueId: string;
  seriesId: string;
  startedAt: number;
  durationSeconds: number;
  pagesTurned: number;
  language: ComicLanguage;
}

export interface ReadingStatsSummary {
  totalDurationSeconds: number;
  totalPagesRead: number;
  issuesCompleted: number;
  currentStreakDays: number;
  byLanguage: Record<ComicLanguage, { durationSeconds: number; pagesRead: number }>;
  recentSessions: (ReadingSession & { issueTitle: string; seriesTitle: string })[];
}

export interface PanelBox {
  /** Normalized left coordinate [0..1] */
  x: number;
  /** Normalized top coordinate [0..1] */
  y: number;
  /** Normalized width [0..1] */
  width: number;
  /** Normalized height [0..1] */
  height: number;
  /** Reading order index (0-based) */
  order: number;
}
