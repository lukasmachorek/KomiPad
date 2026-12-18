import { ContentLanguageFilter } from '@/i18n';
import { ComicLanguage } from '@/types/models';
import { RemoteIssueItem, RemoteSeriesItem } from './types';

const MANGADEX_API = 'https://api.mangadex.org';

interface MangaDexMangaItem {
  id: string;
  attributes: {
    title: Record<string, string>;
    description?: Record<string, string>;
    availableTranslatedLanguages?: string[];
    originalLanguage?: string;
    tags?: { attributes?: { name?: Record<string, string> } }[];
  };
  relationships?: {
    id: string;
    type: string;
    attributes?: {
      fileName?: string;
      name?: string;
    };
  }[];
}

interface MangaDexChapterItem {
  id: string;
  attributes: {
    volume?: string | null;
    chapter?: string | null;
    title?: string | null;
    translatedLanguage: string;
    pages: number;
    externalUrl?: string | null;
  };
}

function pickLocalizedText(
  map: Record<string, string> | undefined,
  preferred: ContentLanguageFilter
): string {
  if (!map) return '';
  if (preferred === 'cs' && map.cs) return map.cs;
  if (map.en) return map.en;
  if (map.cs) return map.cs;
  const first = Object.values(map)[0];
  return first ?? '';
}

export function mapMangaDexResults(
  items: MangaDexMangaItem[],
  preferredLang: ContentLanguageFilter
): RemoteSeriesItem[] {
  return items.map((item) => {
    const coverRel = item.relationships?.find((r) => r.type === 'cover_art');
    const authorRel = item.relationships?.find((r) => r.type === 'author');
    const coverFile = coverRel?.attributes?.fileName;
    const coverUrl = coverFile
      ? `https://uploads.mangadex.org/covers/${item.id}/${coverFile}.512.jpg`
      : null;

    const avail = item.attributes.availableTranslatedLanguages ?? [];
    let language: ComicLanguage = 'en';
    if (preferredLang === 'cs' && avail.includes('cs')) {
      language = 'cs';
    } else if (avail.includes('cs') && !avail.includes('en')) {
      language = 'cs';
    }

    const tags = (item.attributes.tags ?? []).map((t) =>
      (t.attributes?.name?.en ?? '').toLowerCase()
    );
    const isWebtoon = tags.includes('long strip');

    return {
      sourceType: 'mangadex',
      sourceId: item.id,
      title: pickLocalizedText(item.attributes.title, preferredLang) || 'Untitled',
      author: authorRel?.attributes?.name ?? null,
      publisher: 'MangaDex',
      description: pickLocalizedText(item.attributes.description, preferredLang) || null,
      coverUrl,
      language,
      readingDirection: isWebtoon ? 'vertical' : 'rtl',
    };
  });
}

export function mapMangaDexChapters(
  mangaId: string,
  chapters: MangaDexChapterItem[]
): RemoteIssueItem[] {
  return chapters
    .filter((ch) => !ch.attributes.externalUrl && ch.attributes.pages > 0)
    .map((ch) => {
      const chNum = ch.attributes.chapter ? parseFloat(ch.attributes.chapter) : null;
      const numLabel = ch.attributes.chapter ? `Ch. ${ch.attributes.chapter}` : 'Oneshot';
      const titleSuffix = ch.attributes.title ? ` — ${ch.attributes.title}` : '';
      const lang: ComicLanguage = ch.attributes.translatedLanguage === 'cs' ? 'cs' : 'en';

      return {
        sourceType: 'mangadex',
        sourceIssueId: ch.id,
        seriesSourceId: mangaId,
        title: `${numLabel}${titleSuffix} [${lang.toUpperCase()}]`,
        issueNumber: chNum !== null && Number.isFinite(chNum) ? chNum : null,
        volume: ch.attributes.volume ?? null,
        language: lang,
        fileFormat: 'images',
      };
    });
}

export async function searchMangaDex(
  query: string,
  langFilter: ContentLanguageFilter = 'all',
  limit = 24
): Promise<RemoteSeriesItem[]> {
  const params = new URLSearchParams();
  params.set('limit', String(limit));
  params.append('includes[]', 'cover_art');
  params.append('includes[]', 'author');
  params.append('contentRating[]', 'safe');
  params.append('contentRating[]', 'suggestive');
  params.set('hasAvailableChapters', 'true');

  if (query.trim().length > 0) {
    params.set('title', query.trim());
  } else {
    params.set('order[followedCount]', 'desc');
  }

  if (langFilter === 'cs') {
    params.append('availableTranslatedLanguage[]', 'cs');
  } else if (langFilter === 'en') {
    params.append('availableTranslatedLanguage[]', 'en');
  } else {
    params.append('availableTranslatedLanguage[]', 'en');
    params.append('availableTranslatedLanguage[]', 'cs');
  }

  const res = await fetch(`${MANGADEX_API}/manga?${params.toString()}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`MangaDex search failed (${res.status})`);
  }
  const json = (await res.json()) as { data?: MangaDexMangaItem[] };
  return mapMangaDexResults(json.data ?? [], langFilter);
}

export async function listMangaDexChapters(
  mangaId: string,
  langFilter: ContentLanguageFilter = 'all',
  limit = 100
): Promise<RemoteIssueItem[]> {
  const params = new URLSearchParams();
  params.set('limit', String(limit));
  params.set('order[chapter]', 'asc');
  params.append('contentRating[]', 'safe');
  params.append('contentRating[]', 'suggestive');

  if (langFilter === 'cs') {
    params.append('translatedLanguage[]', 'cs');
  } else if (langFilter === 'en') {
    params.append('translatedLanguage[]', 'en');
  } else {
    params.append('translatedLanguage[]', 'en');
    params.append('translatedLanguage[]', 'cs');
  }

  const res = await fetch(`${MANGADEX_API}/manga/${encodeURIComponent(mangaId)}/feed?${params.toString()}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`MangaDex chapters failed (${res.status})`);
  }
  const json = (await res.json()) as { data?: MangaDexChapterItem[] };
  return mapMangaDexChapters(mangaId, json.data ?? []);
}

export async function resolveMangaDexChapterPages(
  chapterId: string,
  dataSaver = false
): Promise<string[]> {
  const res = await fetch(`${MANGADEX_API}/at-home/server/${encodeURIComponent(chapterId)}`, {
    headers: { Accept: 'application/json' },
  });
  if (!res.ok) {
    throw new Error(`MangaDex At-Home failed (${res.status})`);
  }
  const json = (await res.json()) as {
    baseUrl?: string;
    chapter?: { hash?: string; data?: string[]; dataSaver?: string[] };
  };
  const baseUrl = json.baseUrl;
  const hash = json.chapter?.hash;
  const files = dataSaver ? json.chapter?.dataSaver : json.chapter?.data;
  const qualityPath = dataSaver ? 'data-saver' : 'data';

  if (!baseUrl || !hash || !files || files.length === 0) {
    throw new Error('MangaDex chapter has no downloadable page URLs.');
  }

  return files.map((file) => `${baseUrl}/${qualityPath}/${hash}/${file}`);
}
