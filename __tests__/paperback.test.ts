import { cheerioShim } from '@/services/paperback/cheerioShim';
import {
  buildManifestCandidateUrls,
  parsePaperbackManifest,
} from '@/services/paperback/repoClient';
import {
  InstalledPaperbackSource,
  listPaperbackExtensionIssues,
  resolvePaperbackChapterPages,
  searchPaperbackExtension,
} from '@/services/paperback/runtime';

describe('Paperback Extension Host (cheerioShim, repoClient, runtime)', () => {
  it('parses HTML and executes Cheerio/jQuery traversal cleanly without Node built-ins', () => {
    const $ = cheerioShim.load(`
      <div class="grid">
        <article class="card" data-id="c-1">
          <a href="/comic/1"><img src="https://img.example/1.jpg" /><span class="title">Alpha #1</span></a>
        </article>
        <article class="card" data-id="c-2">
          <a href="/comic/2"><img src="https://img.example/2.jpg" /><span class="title">Beta #2</span></a>
        </article>
      </div>
    `);

    const titles: string[] = [];
    $('article.card').each((_, el) => {
      titles.push($(el).find('.title').text().trim());
    });

    expect(titles).toEqual(['Alpha #1', 'Beta #2']);
    expect($('article.card').first().data('id')).toBe('c-1');
    expect($('article.card').eq(1).find('img').attr('src')).toBe('https://img.example/2.jpg');
  });

  it('builds versioning.json candidates from GitHub repo URLs and parses Paperback 0.8 manifests', () => {
    const candidates = buildManifestCandidateUrls('https://github.com/example-org/sample-extensions');
    expect(candidates).toContain('https://example-org.github.io/sample-extensions/0.8/versioning.json');
    expect(candidates).toContain('https://example-org.github.io/sample-extensions/versioning.json');

    const manifest = parsePaperbackManifest(
      {
        repository: { name: 'Sample Repo' },
        sources: [
          {
            id: 'DemoComic',
            name: 'Demo Comic Source',
            version: '1.2.0',
            author: 'Dev',
            desc: 'Sample source',
            icon: 'icon.png',
            websiteBaseURL: 'https://demo.example',
          },
        ],
      },
      'https://example-org.github.io/sample-extensions/0.8/versioning.json'
    );

    expect(manifest.repoName).toBe('Sample Repo');
    expect(manifest.sources[0].sourceJsUrl).toBe(
      'https://example-org.github.io/sample-extensions/0.8/DemoComic/source.js'
    );
    expect(manifest.sources[0].iconUrl).toBe(
      'https://example-org.github.io/sample-extensions/0.8/DemoComic/includes/icon.png'
    );
  });

  it('evaluates a Paperback 0.8 source.js bundle end-to-end (search, chapters, pages + headers)', async () => {
    const mockSourceJs = `
      class DemoSource {
        constructor(cheerio) {
          this.cheerio = cheerio;
          this.requestManager = App.createRequestManager({
            requestsPerSecond: 10,
            interceptor: {
              interceptRequest: async (req) => {
                req.headers = Object.assign({}, req.headers, { 'X-Custom-Header': 'KomiPadOK' });
                return req;
              }
            }
          });
        }
        async getSearchResults(query) {
          const $ = this.cheerio.load('<div class="item"><a href="hero-1">Hero Vol 1</a></div>');
          const id = $('.item a').attr('href');
          const title = $('.item a').text();
          return App.createPagedResults({
            results: [
              App.createPartialSourceManga({
                mangaId: id,
                title: title + ' (' + query.title + ')',
                image: 'https://cdn.example/cover.jpg'
              })
            ]
          });
        }
        async getChapters(mangaId) {
          return [
            App.createChapter({ id: mangaId + '-ch1', chapNum: 1, name: 'Issue #1', langCode: 'en' })
          ];
        }
        async getChapterDetails(mangaId, chapterId) {
          return App.createChapterDetails({
            id: chapterId,
            mangaId: mangaId,
            pages: ['https://cdn.example/p1.jpg', 'https://cdn.example/p2.jpg']
          });
        }
      }
      Sources.DemoSource = DemoSource;
    `;

    const installed: InstalledPaperbackSource = {
      id: 'pbsrc_1',
      repoId: 'pbrepo_1',
      sourceId: 'DemoSource',
      name: 'Demo Source',
      version: '1.0.0',
      iconUrl: null,
      author: 'Test',
      description: null,
      websiteBaseURL: 'https://demo.example',
      sourceJs: mockSourceJs,
      installedAt: Date.now(),
    };

    const searchRes = await searchPaperbackExtension(installed, 'Spider');
    expect(searchRes.length).toBe(1);
    expect(searchRes[0].title).toBe('Hero Vol 1 (Spider)');
    expect(searchRes[0].feedUrl).toBe('hero-1');

    const issues = await listPaperbackExtensionIssues(installed, 'hero-1');
    expect(issues.length).toBe(1);
    expect(issues[0].title).toBe('Issue #1');
    expect(issues[0].sourceIssueId).toBe('pbsrc_1::hero-1::hero-1-ch1');

    const resolved = await resolvePaperbackChapterPages(installed, 'hero-1', 'hero-1-ch1');
    expect(resolved.pages).toEqual(['https://cdn.example/p1.jpg', 'https://cdn.example/p2.jpg']);
    expect(resolved.headers.Referer).toBe('https://demo.example/');
    expect(resolved.headers['X-Custom-Header']).toBe('KomiPadOK');
  });
});
