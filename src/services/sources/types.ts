import { ComicFileFormat, ComicLanguage, ReadingDirection, SourceType } from '@/types/models';

export interface RemoteSeriesItem {
  sourceType: SourceType;
  sourceId: string;
  title: string;
  publisher?: string | null;
  author?: string | null;
  description?: string | null;
  coverUrl?: string | null;
  language: ComicLanguage;
  readingDirection: ReadingDirection;
  /** For OPDS navigation or direct series feed URL */
  feedUrl?: string | null;
  /** Optional auth header for private OPDS servers */
  authHeader?: string | null;
}

export interface RemoteIssueItem {
  sourceType: SourceType;
  sourceIssueId: string;
  seriesSourceId: string;
  title: string;
  issueNumber: number | null;
  volume?: string | null;
  language: ComicLanguage;
  fileFormat: ComicFileFormat;
  /** Direct archive URL (Internet Archive / OPDS) */
  downloadUrl?: string | null;
  /** Optional page image URLs (MangaDex chapter) */
  pageUrls?: string[];
  fileSizeBytes?: number;
  authHeader?: string | null;
}

export interface OpdsCatalogNode {
  title: string;
  navigationLinks: { title: string; href: string }[];
  entries: RemoteSeriesItem[];
  acquisitions: RemoteIssueItem[];
  nextPageUrl?: string | null;
}
