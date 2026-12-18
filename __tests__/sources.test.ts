import {
  buildInternetArchiveQuery,
  extractArchiveDownloadableIssues,
} from '@/services/sources/internetArchiveSource';
import {
  mapMangaDexChapters,
  mapMangaDexResults,
} from '@/services/sources/mangadexSource';
import {
  buildBasicAuthHeader,
  parseOpds12Xml,
  parseOpds20Json,
} from '@/services/sources/opdsSource';

describe('Catalog sources (Internet Archive, MangaDex EN/CS, OPDS 1.2/2.0)', () => {
  it('builds Internet Archive queries with language filters and prefers CBZ downloads', () => {
    const qCs = buildInternetArchiveQuery('Spider', 'cs');
    expect(qCs).toContain('Czech');
    expect(qCs).toContain('Spider');

    const issues = extractArchiveDownloadableIssues('timely_classic_01', {
      metadata: { title: 'Classic Timely #1', language: 'eng' },
      files: [
        { name: 'classic_01.pdf', size: '5000000' },
        { name: 'classic_01.cbz', size: '4200000' },
      ],
    });
    expect(issues.length).toBe(1);
    expect(issues[0].fileFormat).toBe('cbz');
    expect(issues[0].downloadUrl).toBe(
      'https://archive.org/download/timely_classic_01/classic_01.cbz'
    );
  });

  it('maps MangaDex EN & CS results and filters external-only chapters', () => {
    const series = mapMangaDexResults(
      [
        {
          id: 'md-1',
          attributes: {
            title: { en: 'Sample Hero', cs: 'Ukázkový Hrdina' },
            availableTranslatedLanguages: ['en', 'cs'],
            tags: [],
          },
          relationships: [
            { id: 'c1', type: 'cover_art', attributes: { fileName: 'cover.jpg' } },
          ],
        },
      ],
      'cs'
    );
    expect(series[0].title).toBe('Ukázkový Hrdina');
    expect(series[0].language).toBe('cs');

    const chapters = mapMangaDexChapters('md-1', [
      {
        id: 'ch-1',
        attributes: { chapter: '1', title: 'Start', translatedLanguage: 'cs', pages: 24 },
      },
      {
        id: 'ch-ext',
        attributes: {
          chapter: '2',
          translatedLanguage: 'en',
          pages: 0,
          externalUrl: 'https://example.com',
        },
      },
    ]);
    expect(chapters.length).toBe(1);
    expect(chapters[0].language).toBe('cs');
  });

  it('parses OPDS 1.2 Atom XML and OPDS 2.0 JSON (Komga/Kavita) with Basic Auth', () => {
    // "lukas:secret" in base64 is "bHVrYXM6c2VjcmV0"
    expect(buildBasicAuthHeader('lukas', 'secret')).toBe('Basic bHVrYXM6c2VjcmV0');

    const xml = `<?xml version="1.0" encoding="UTF-8"?>
    <feed xmlns="http://www.w3.org/2005/Atom" xmlns:dc="http://purl.org/dc/terms/">
      <title>My Komga Marvel Library</title>
      <entry>
        <id>urn:issue:1</id>
        <title>Daredevil #001</title>
        <dc:language>en</dc:language>
        <link rel="http://opds-spec.org/acquisition" type="application/vnd.comicbook+zip" href="/books/1/file.cbz"/>
      </entry>
    </feed>`;

    const node12 = parseOpds12Xml(xml, 'http://192.168.1.5:25600/opds/v1.2/catalog');
    expect(node12.title).toBe('My Komga Marvel Library');
    expect(node12.acquisitions.length).toBe(1);
    expect(node12.acquisitions[0].downloadUrl).toBe(
      'http://192.168.1.5:25600/books/1/file.cbz'
    );

    const node20 = parseOpds20Json(
      {
        metadata: { title: 'Komga v2' },
        publications: [
          {
            metadata: { identifier: 'p1', title: 'X-Men #1', language: 'cs' },
            links: [
              {
                rel: 'http://opds-spec.org/acquisition',
                href: '/api/v1/books/p1/file',
                type: 'application/x-cbz',
              },
            ],
          },
        ],
      },
      'http://192.168.1.5:25600/opds/v2/catalog'
    );
    expect(node20.acquisitions[0].language).toBe('cs');
    expect(node20.acquisitions[0].fileFormat).toBe('cbz');
  });
});
