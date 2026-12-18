import { ContentLanguageFilter } from '@/i18n';
import { normalizeLanguageCode } from '@/services/archive/comicInfoParser';
import { ComicFileFormat, ComicLanguage } from '@/types/models';
import { RemoteIssueItem, RemoteSeriesItem } from './types';

const ARCHIVE_SEARCH_URL = 'https://archive.org/advancedsearch.php';

export interface ArchiveSearchDoc {
  identifier: string;
  title?: string | string[];
  creator?: string | string[];
  publisher?: string | string[];
  description?: string | string[];
  language?: string | string[];
}

export interface ArchiveMetadataFile {
  name: string;
  format?: string;
  size?: string | number;
}

export interface ArchiveMetadataResponse {
  metadata?: {
    identifier?: string;
    title?: string;
    creator?: string | string[];
    publisher?: string | string[];
    description?: string | string[];
    language?: string | string[];
  };
  files?: ArchiveMetadataFile[];
}

function pickString(value?: string | string[]): string | null {
  if (!value) return null;
  if (Array.isArray(value)) return value[0] ? String(value[0]) : null;
  return String(value);
}

export function buildInternetArchiveQuery(
  query: string,
  langFilter: ContentLanguageFilter
): string {
  const parts: string[] = [
    '(collection:(comics OR comicbookplus OR comics_inbox) OR subject:(comics OR "comic books"))',
    'mediatype:texts',
  ];
  const trimmed = query.trim();
  if (trimmed.length > 0) {
    const escaped = trimmed.replace(/"/g, '\\"');
    parts.push(`(title:("${escaped}") OR description:("${escaped}") OR creator:("${escaped}"))`);
  }
  if (langFilter === 'en') {
    parts.push('(language:eng OR language:English)');
  } else if (langFilter === 'cs') {
    parts.push('(language:cze OR language:ces OR language:Czech)');
  }
  return parts.join(' AND ');
}

export function mapArchiveDocsToSeries(docs: ArchiveSearchDoc[]): RemoteSeriesItem[] {
  return docs
    .filter((doc) => Boolean(doc.identifier))
    .map((doc) => {
      const langRaw = pickString(doc.language);
      const language: ComicLanguage = langRaw ? normalizeLanguageCode(langRaw) : 'en';
      return {
        sourceType: 'archive',
        sourceId: doc.identifier,
        title: pickString(doc.title) || doc.identifier,
        author: pickString(doc.creator),
        publisher: pickString(doc.publisher) || 'Internet Archive',
        description: pickString(doc.description),
        coverUrl: `https://archive.org/services/img/${encodeURIComponent(doc.identifier)}`,
        language,
        readingDirection: 'ltr',
      };
    });
}

export function extractArchiveDownloadableIssues(
  identifier: string,
  payload: ArchiveMetadataResponse,
  fallbackLanguage: ComicLanguage = 'en'
): RemoteIssueItem[] {
  const files = payload.files ?? [];
  const metaTitle = payload.metadata?.title || identifier;
  const langRaw = pickString(payload.metadata?.language);
  const language = langRaw ? normalizeLanguageCode(langRaw) : fallbackLanguage;

  // Prefer CBZ over CBR over PDF when multiple derived formats exist
  const comicFiles = files.filter((f) => /\.(cbz|cbr|pdf)$/i.test(f.name));
  const cbzFiles = comicFiles.filter((f) => /\.cbz$/i.test(f.name));
  const selectedFiles = cbzFiles.length > 0 ? cbzFiles : comicFiles;

  return selectedFiles.map((file, idx) => {
    const lower = file.name.toLowerCase();
    const format: ComicFileFormat = lower.endsWith('.pdf')
      ? 'pdf'
      : lower.endsWith('.cbr')
        ? 'cbr'
        : 'cbz';
    const cleanLabel =
      selectedFiles.length === 1
        ? metaTitle
        : file.name.replace(/\.(cbz|cbr|pdf)$/i, '').replace(/_/g, ' ');

    return {
      sourceType: 'archive',
      sourceIssueId: `${identifier}/${file.name}`,
      seriesSourceId: identifier,
      title: cleanLabel,
      issueNumber: idx + 1,
      language,
      fileFormat: format,
      downloadUrl: `https://archive.org/download/${encodeURIComponent(identifier)}/${encodeURIComponent(file.name)}`,
      fileSizeBytes: file.size ? Number(file.size) : undefined,
    };
  });
}

export async function searchInternetArchiveComics(
  query: string,
  langFilter: ContentLanguageFilter = 'all',
  rows = 24
): Promise<RemoteSeriesItem[]> {
  const q = buildInternetArchiveQuery(query, langFilter);
  const params = new URLSearchParams({
    q,
    output: 'json',
    rows: String(rows),
    page: '1',
  });
  for (const field of ['identifier', 'title', 'creator', 'publisher', 'description', 'language']) {
    params.append('fl[]', field);
  }
  params.append('sort[]', 'downloads desc');

  const response = await fetch(`${ARCHIVE_SEARCH_URL}?${params.toString()}`, {
    headers: { Accept: 'application/json' },
  });
  if (!response.ok) {
    throw new Error(`Internet Archive search failed (${response.status})`);
  }
  const json = (await response.json()) as { response?: { docs?: ArchiveSearchDoc[] } };
  return mapArchiveDocsToSeries(json.response?.docs ?? []);
}

export async function getInternetArchiveIssues(
  identifier: string,
  fallbackLanguage: ComicLanguage = 'en'
): Promise<RemoteIssueItem[]> {
  const response = await fetch(
    `https://archive.org/metadata/${encodeURIComponent(identifier)}`,
    { headers: { Accept: 'application/json' } }
  );
  if (!response.ok) {
    throw new Error(`Internet Archive metadata failed (${response.status})`);
  }
  const payload = (await response.json()) as ArchiveMetadataResponse;
  return extractArchiveDownloadableIssues(identifier, payload, fallbackLanguage);
}
