import { XMLParser } from 'fast-xml-parser';
import { normalizeLanguageCode } from '@/services/archive/comicInfoParser';
import { ComicFileFormat } from '@/types/models';
import { OpdsCatalogNode, RemoteIssueItem, RemoteSeriesItem } from './types';

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  isArray: (tagName) => tagName === 'entry' || tagName === 'link',
});

export function buildBasicAuthHeader(
  username?: string | null,
  password?: string | null
): string | null {
  if (!username) return null;
  const raw = `${username}:${password ?? ''}`;
  // Pure JS base64 encode (works identically in Hermes, Web, and Node)
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const bytes = new TextEncoder().encode(raw);
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i];
    const b = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const c = i + 2 < bytes.length ? bytes[i + 2] : 0;
    const triple = (a << 16) | (b << 8) | c;
    out += chars[(triple >> 18) & 63];
    out += chars[(triple >> 12) & 63];
    out += i + 1 < bytes.length ? chars[(triple >> 6) & 63] : '=';
    out += i + 2 < bytes.length ? chars[triple & 63] : '=';
  }
  return `Basic ${out}`;
}

export function resolveRelativeUrl(baseUrl: string, href: string): string {
  if (/^https?:\/\//i.test(href)) return href;
  try {
    return new URL(href, baseUrl).toString();
  } catch {
    return href;
  }
}

function guessComicFormatFromLink(type?: string, href?: string): ComicFileFormat | null {
  const t = (type ?? '').toLowerCase();
  const h = (href ?? '').toLowerCase();
  if (t.includes('cbz') || t.includes('comicbook+zip') || h.endsWith('.cbz')) return 'cbz';
  if (t.includes('cbr') || t.includes('comicbook-rar') || t.includes('rar') || h.endsWith('.cbr')) return 'cbr';
  if (t.includes('pdf') || h.endsWith('.pdf')) return 'pdf';
  if (t.includes('zip') || h.endsWith('.zip')) return 'cbz';
  return null;
}

interface AtomLink {
  '@_rel'?: string;
  '@_href'?: string;
  '@_type'?: string;
  '@_title'?: string;
}

interface AtomEntry {
  id?: string;
  title?: string | { '#text'?: string };
  summary?: string | { '#text'?: string };
  content?: string | { '#text'?: string };
  author?: { name?: string } | { name?: string }[];
  'dc:language'?: string;
  'dcterms:language'?: string;
  'dc:publisher'?: string;
  link?: AtomLink[];
}

function textOf(node?: string | { '#text'?: string }): string {
  if (!node) return '';
  if (typeof node === 'string') return node.trim();
  return String(node['#text'] ?? '').trim();
}

/**
 * Parses an OPDS 1.2 Atom XML feed (Komga, Kavita, Ubooquity, Calibre, public OPDS feeds).
 */
export function parseOpds12Xml(
  xml: string,
  feedUrl: string,
  authHeader?: string | null
): OpdsCatalogNode {
  const parsed = xmlParser.parse(xml) as {
    feed?: {
      title?: string | { '#text'?: string };
      link?: AtomLink[];
      entry?: AtomEntry[];
    };
  };

  const feed = parsed.feed;
  const title = textOf(feed?.title) || 'OPDS Catalog';
  const feedLinks = feed?.link ?? [];
  const nextLink = feedLinks.find((l) => l['@_rel'] === 'next')?.['@_href'];

  const navigationLinks: { title: string; href: string }[] = [];
  const entries: RemoteSeriesItem[] = [];
  const acquisitions: RemoteIssueItem[] = [];

  for (const entry of feed?.entry ?? []) {
    const entryTitle = textOf(entry.title) || 'Untitled';
    const entryId = entry.id || `${feedUrl}#${entryTitle}`;
    const links = entry.link ?? [];

    const coverHref = links.find(
      (l) =>
        l['@_rel'] === 'http://opds-spec.org/image' ||
        l['@_rel'] === 'http://opds-spec.org/image/thumbnail' ||
        l['@_rel'] === 'cover'
    )?.['@_href'];

    const acqLink = links.find((l) => {
      const rel = (l['@_rel'] ?? '').toLowerCase();
      return (
        rel.includes('acquisition') &&
        guessComicFormatFromLink(l['@_type'], l['@_href']) !== null
      );
    });

    const subFeedLink = links.find((l) => {
      const type = (l['@_type'] ?? '').toLowerCase();
      const rel = (l['@_rel'] ?? '').toLowerCase();
      return (
        (type.includes('application/atom+xml') || rel === 'subsection') &&
        Boolean(l['@_href'])
      );
    });

    const lang = normalizeLanguageCode(entry['dc:language'] || entry['dcterms:language']);
    const authorNode = Array.isArray(entry.author) ? entry.author[0] : entry.author;

    if (acqLink && acqLink['@_href']) {
      const fmt = guessComicFormatFromLink(acqLink['@_type'], acqLink['@_href']) ?? 'cbz';
      acquisitions.push({
        sourceType: 'opds',
        sourceIssueId: entryId,
        seriesSourceId: feedUrl,
        title: entryTitle,
        issueNumber: acquisitions.length + 1,
        language: lang,
        fileFormat: fmt,
        downloadUrl: resolveRelativeUrl(feedUrl, acqLink['@_href']),
        authHeader: authHeader ?? null,
      });
    } else if (subFeedLink && subFeedLink['@_href']) {
      const resolvedHref = resolveRelativeUrl(feedUrl, subFeedLink['@_href']);
      if (coverHref) {
        entries.push({
          sourceType: 'opds',
          sourceId: entryId,
          title: entryTitle,
          author: authorNode?.name ?? null,
          publisher: entry['dc:publisher'] ?? 'OPDS',
          description: textOf(entry.summary) || textOf(entry.content) || null,
          coverUrl: resolveRelativeUrl(feedUrl, coverHref),
          language: lang,
          readingDirection: 'ltr',
          feedUrl: resolvedHref,
          authHeader: authHeader ?? null,
        });
      } else {
        navigationLinks.push({
          title: entryTitle,
          href: resolvedHref,
        });
      }
    }
  }

  return {
    title,
    navigationLinks,
    entries,
    acquisitions,
    nextPageUrl: nextLink ? resolveRelativeUrl(feedUrl, nextLink) : null,
  };
}

/**
 * Parses an OPDS 2.0 JSON feed (Komga OPDS v2 / Readium OPDS 2).
 */
export function parseOpds20Json(
  payload: Record<string, unknown>,
  feedUrl: string,
  authHeader?: string | null
): OpdsCatalogNode {
  const metadata = (payload.metadata ?? {}) as { title?: string };
  const title = metadata.title || 'OPDS 2.0 Catalog';

  const navigationLinks: { title: string; href: string }[] = [];
  const entries: RemoteSeriesItem[] = [];
  const acquisitions: RemoteIssueItem[] = [];

  const navItems = (payload.navigation ?? []) as { title?: string; href?: string }[];
  for (const nav of navItems) {
    if (nav.href) {
      navigationLinks.push({
        title: nav.title || nav.href,
        href: resolveRelativeUrl(feedUrl, nav.href),
      });
    }
  }

  const publications = (payload.publications ?? []) as {
    metadata?: {
      identifier?: string;
      title?: string;
      language?: string;
      description?: string;
      author?: { name?: string } | { name?: string }[];
      publisher?: string | { name?: string };
    };
    links?: { rel?: string; href?: string; type?: string }[];
    images?: { href?: string }[];
  }[];

  for (const pub of publications) {
    const pubTitle = pub.metadata?.title || 'Untitled';
    const pubId = pub.metadata?.identifier || `${feedUrl}#${pubTitle}`;
    const lang = normalizeLanguageCode(pub.metadata?.language);
    const acq = (pub.links ?? []).find(
      (l) =>
        (l.rel ?? '').includes('acquisition') &&
        guessComicFormatFromLink(l.type, l.href) !== null
    );
    if (acq?.href) {
      acquisitions.push({
        sourceType: 'opds',
        sourceIssueId: pubId,
        seriesSourceId: feedUrl,
        title: pubTitle,
        issueNumber: acquisitions.length + 1,
        language: lang,
        fileFormat: guessComicFormatFromLink(acq.type, acq.href) ?? 'cbz',
        downloadUrl: resolveRelativeUrl(feedUrl, acq.href),
        authHeader: authHeader ?? null,
      });
    } else if (pub.images?.[0]?.href && pub.links?.[0]?.href) {
      entries.push({
        sourceType: 'opds',
        sourceId: pubId,
        title: pubTitle,
        description: pub.metadata?.description ?? null,
        coverUrl: resolveRelativeUrl(feedUrl, pub.images[0].href),
        language: lang,
        readingDirection: 'ltr',
        feedUrl: resolveRelativeUrl(feedUrl, pub.links[0].href),
        authHeader: authHeader ?? null,
      });
    }
  }

  const links = (payload.links ?? []) as { rel?: string; href?: string }[];
  const nextHref = links.find((l) => l.rel === 'next')?.href;

  return {
    title,
    navigationLinks,
    entries,
    acquisitions,
    nextPageUrl: nextHref ? resolveRelativeUrl(feedUrl, nextHref) : null,
  };
}

export async function fetchOpdsFeed(
  feedUrl: string,
  authHeader?: string | null
): Promise<OpdsCatalogNode> {
  const headers: Record<string, string> = {
    Accept: 'application/opds+json, application/atom+xml, application/xml, text/xml',
  };
  if (authHeader) {
    headers.Authorization = authHeader;
  }

  const res = await fetch(feedUrl, { headers });
  if (!res.ok) {
    throw new Error(`OPDS feed request failed (${res.status})`);
  }

  const contentType = res.headers.get('content-type') ?? '';
  const body = await res.text();
  const trimmed = body.trim();

  if (contentType.includes('json') || trimmed.startsWith('{')) {
    const json = JSON.parse(trimmed) as Record<string, unknown>;
    return parseOpds20Json(json, feedUrl, authHeader);
  }

  return parseOpds12Xml(trimmed, feedUrl, authHeader);
}
