import { XMLParser } from 'fast-xml-parser';
import { ComicInfoMetadata, ComicLanguage, ReadingDirection } from '@/types/models';

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  trimValues: true,
  parseTagValue: false,
});

export interface ParsedComicDescriptor {
  seriesTitle: string;
  issueTitle: string;
  issueNumber: number | null;
  volume: string | null;
  publisher: string | null;
  author: string | null;
  description: string | null;
  language: ComicLanguage;
  readingDirection: ReadingDirection;
  comicInfo: ComicInfoMetadata | null;
}

export function normalizeLanguageCode(raw?: string | null): ComicLanguage {
  if (!raw) return 'en';
  const lowered = raw.trim().toLowerCase();
  if (lowered === 'cs' || lowered === 'cz' || lowered === 'ces' || lowered === 'cze' || lowered.startsWith('cs-') || lowered.includes('czech') || lowered.includes('česk')) {
    return 'cs';
  }
  if (lowered === 'en' || lowered === 'eng' || lowered.startsWith('en-') || lowered.includes('english')) {
    return 'en';
  }
  return 'other';
}

export function parseComicInfoXml(xmlContent: string): ComicInfoMetadata | null {
  try {
    const parsed = xmlParser.parse(xmlContent) as { ComicInfo?: Record<string, unknown> };
    const root = parsed?.ComicInfo;
    if (!root || typeof root !== 'object') return null;

    const str = (key: string): string | undefined => {
      const v = root[key];
      if (v === undefined || v === null) return undefined;
      const s = String(v).trim();
      return s.length > 0 ? s : undefined;
    };

    const num = (key: string): number | undefined => {
      const s = str(key);
      if (!s) return undefined;
      const n = Number(s);
      return Number.isFinite(n) ? n : undefined;
    };

    const mangaRaw = str('Manga');
    const manga =
      mangaRaw === 'Yes' || mangaRaw === 'No' || mangaRaw === 'YesAndRightToLeft'
        ? mangaRaw
        : undefined;

    return {
      title: str('Title'),
      series: str('Series'),
      number: num('Number'),
      volume: str('Volume'),
      summary: str('Summary'),
      writer: str('Writer'),
      penciller: str('Penciller'),
      publisher: str('Publisher'),
      year: num('Year'),
      languageISO: str('LanguageISO'),
      manga,
      pageCount: num('PageCount'),
    };
  } catch {
    return null;
  }
}

/**
 * Parses common Western / Marvel comic filenames such as:
 * - "Amazing Spider-Man #001 (2022).cbz"
 * - "Ultimate Spider-Man v01 012 (2001) [CZ].cbr"
 * - "Daredevil - Born Again (1986).pdf"
 */
export function parseComicFilename(filename: string): {
  seriesTitle: string;
  issueTitle: string;
  issueNumber: number | null;
  volume: string | null;
  language: ComicLanguage;
} {
  const baseName = filename
    .replace(/^.*[\\/]/, '')
    .replace(/\.(cbz|cbr|pdf|zip|rar)$/i, '')
    .replace(/_/g, ' ')
    .trim();

  let language: ComicLanguage = 'en';
  if (/(\[|\(|\b)(cz|cs|cesky|česky|czech)(\]|\)|\b)/i.test(baseName)) {
    language = 'cs';
  }

  // Strip common scan/release tags in parentheses/brackets while keeping year if helpful
  const stripped = baseName
    .replace(/\[[^\]]*\]/g, ' ')
    .replace(/\((?:digital|scan|webrip|c2c|cz|cs|eng|en|[^)]*empire[^)]*|[^)]*getcomics[^)]*)\)/gi, ' ')
    .replace(/\(\d{4}\)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  let volume: string | null = null;
  const volMatch = stripped.match(/\b(?:v|vol\.?)\s*(\d+)\b/i);
  if (volMatch) {
    volume = volMatch[1];
  }

  let issueNumber: number | null = null;
  let seriesTitle = stripped;

  // Match "#001" or "#12.5"
  const hashMatch = stripped.match(/^(.*?)\s*#\s*(\d+(?:\.\d+)?)\b/);
  if (hashMatch) {
    seriesTitle = hashMatch[1].replace(/\b(?:v|vol\.?)\s*\d+\b/gi, '').trim();
    issueNumber = parseFloat(hashMatch[2]);
  } else {
    // Match trailing issue number like "Ultimate Spider-Man v01 012" or "X-Men 045"
    const trailingNum = stripped.match(/^(.*?)\s+(\d{1,4}(?:\.\d+)?)$/);
    if (trailingNum && trailingNum[1].trim().length >= 2) {
      seriesTitle = trailingNum[1].replace(/\b(?:v|vol\.?)\s*\d+\b/gi, '').trim();
      issueNumber = parseFloat(trailingNum[2]);
    }
  }

  seriesTitle = seriesTitle.replace(/[-–—:]\s*$/, '').trim() || baseName || 'Untitled Comic';
  const issueTitle =
    issueNumber !== null
      ? `${seriesTitle} #${Number.isInteger(issueNumber) ? String(issueNumber).padStart(3, '0') : issueNumber}`
      : stripped || baseName;

  return {
    seriesTitle,
    issueTitle,
    issueNumber,
    volume,
    language,
  };
}

export function buildComicDescriptor(
  filename: string,
  comicInfoXml?: string | null
): ParsedComicDescriptor {
  const fromFilename = parseComicFilename(filename);
  const comicInfo = comicInfoXml ? parseComicInfoXml(comicInfoXml) : null;

  const seriesTitle = comicInfo?.series || fromFilename.seriesTitle;
  const issueNumber = comicInfo?.number ?? fromFilename.issueNumber;
  const issueTitle =
    comicInfo?.title ||
    (issueNumber !== null
      ? `${seriesTitle} #${Number.isInteger(issueNumber) ? String(issueNumber).padStart(3, '0') : issueNumber}`
      : fromFilename.issueTitle);

  const language = comicInfo?.languageISO
    ? normalizeLanguageCode(comicInfo.languageISO)
    : fromFilename.language;

  const readingDirection: ReadingDirection =
    comicInfo?.manga === 'YesAndRightToLeft' ? 'rtl' : 'ltr';

  const authors = [comicInfo?.writer, comicInfo?.penciller].filter(Boolean);

  return {
    seriesTitle,
    issueTitle,
    issueNumber,
    volume: comicInfo?.volume ?? fromFilename.volume,
    publisher: comicInfo?.publisher ?? null,
    author: authors.length > 0 ? authors.join(', ') : null,
    description: comicInfo?.summary ?? null,
    language,
    readingDirection,
    comicInfo,
  };
}
