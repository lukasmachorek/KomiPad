import { normalizeLanguageCode } from '@/services/archive/comicInfoParser';
import { RemoteIssueItem, RemoteSeriesItem } from '@/services/sources/types';
import { ComicLanguage } from '@/types/models';
import { cheerioShim } from './cheerioShim';

export interface InstalledPaperbackSource {
  id: string;
  repoId: string;
  sourceId: string;
  name: string;
  version: string;
  iconUrl: string | null;
  author: string | null;
  description: string | null;
  websiteBaseURL: string | null;
  sourceJs: string;
  installedAt: number;
}

interface PBRequest {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  param?: string;
  data?: unknown;
  cookies?: { name: string; value: string }[];
}

interface PBResponse {
  data: string;
  rawData: Uint8Array;
  status: number;
  headers: Record<string, string>;
  request: PBRequest;
}

interface PBInterceptor {
  interceptRequest?: (req: PBRequest) => Promise<PBRequest> | PBRequest;
  interceptResponse?: (res: PBResponse) => Promise<PBResponse> | PBResponse;
}

export interface PaperbackStateAdapter {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
}

const DEFAULT_UA =
  'Mozilla/5.0 (iPad; CPU OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

function buildFullUrl(url: string, param?: string): string {
  if (!param) return url;
  if (param.startsWith('?') || param.startsWith('&') || param.startsWith('/')) {
    return `${url}${param}`;
  }
  return url.includes('?') ? `${url}&${param}` : `${url}?${param}`;
}

export function createPaperbackAppHost(stateAdapter?: PaperbackStateAdapter) {
  const memoryState = new Map<string, unknown>();

  const stateStore: PaperbackStateAdapter = stateAdapter ?? {
    async get(key: string) {
      return memoryState.get(key);
    },
    async set(key: string, value: unknown) {
      memoryState.set(key, value);
    },
  };

  const identity = <T,>(obj: T): T => obj;

  const createRequestManager = (opts?: {
    requestsPerSecond?: number;
    requestTimeout?: number;
    interceptor?: PBInterceptor;
  }) => {
    const rps = Math.max(0.5, opts?.requestsPerSecond ?? 4);
    const minIntervalMs = Math.round(1000 / rps);
    const interceptor = opts?.interceptor;
    let lastReqAt = 0;

    return {
      requestsPerSecond: rps,
      requestTimeout: opts?.requestTimeout ?? 20000,
      interceptor,

      async schedule(reqInput: PBRequest): Promise<PBResponse> {
        const now = Date.now();
        const waitMs = Math.max(0, lastReqAt + minIntervalMs - now);
        if (waitMs > 0) {
          await new Promise((resolve) => setTimeout(resolve, waitMs));
        }
        lastReqAt = Date.now();

        let req: PBRequest = {
          ...reqInput,
          method: (reqInput.method || 'GET').toUpperCase(),
          headers: { ...(reqInput.headers ?? {}) },
        };

        if (interceptor?.interceptRequest) {
          req = await interceptor.interceptRequest(req);
        }

        const headers: Record<string, string> = {
          'User-Agent': DEFAULT_UA,
          ...(req.headers ?? {}),
        };

        if (req.cookies && req.cookies.length > 0 && !headers.Cookie && !headers.cookie) {
          headers.Cookie = req.cookies.map((c) => `${c.name}=${c.value}`).join('; ');
        }

        let body: string | undefined;
        if (req.data !== undefined && req.data !== null && req.method !== 'GET' && req.method !== 'HEAD') {
          if (typeof req.data === 'string') {
            body = req.data;
          } else if (typeof req.data === 'object') {
            const contentType = headers['Content-Type'] ?? headers['content-type'] ?? '';
            if (contentType.includes('x-www-form-urlencoded')) {
              const params = new URLSearchParams();
              for (const [k, v] of Object.entries(req.data as Record<string, unknown>)) {
                params.set(k, String(v ?? ''));
              }
              body = params.toString();
            } else {
              body = JSON.stringify(req.data);
              if (!contentType) headers['Content-Type'] = 'application/json';
            }
          }
        }

        const fullUrl = buildFullUrl(req.url, req.param);
        const fetchRes = await fetch(fullUrl, {
          method: req.method,
          headers,
          body,
        });

        const text = await fetchRes.text();
        const resHeaders: Record<string, string> = {};
        fetchRes.headers.forEach((v, k) => {
          resHeaders[k] = v;
        });

        let pbRes: PBResponse = {
          data: text,
          rawData: new TextEncoder().encode(text),
          status: fetchRes.status,
          headers: resHeaders,
          request: req,
        };

        if (interceptor?.interceptResponse) {
          pbRes = await interceptor.interceptResponse(pbRes);
        }

        return pbRes;
      },
    };
  };

  const App = {
    createRequestManager,
    createRequest: identity,
    createSourceManga: identity,
    createMangaInfo: identity,
    createPartialSourceManga: identity,
    createChapter: identity,
    createChapterDetails: identity,
    createPagedResults: identity,
    createHomeSection: identity,
    createTag: identity,
    createTagSection: identity,
    createCookie: identity,
    createIconText: identity,
    createSearchRequest: identity,
    createDUISection: identity,
    createDUINavigationButton: identity,
    createDUILabel: identity,
    createDUIInputField: identity,
    createDUISwitch: identity,
    createDUISelect: identity,
    createDUIButton: identity,
    createDUIForm: identity,
    createSourceStateManager: () => ({
      retrieve: (key: string) => stateStore.get(key),
      store: (key: string, value: unknown) => stateStore.set(key, value),
      keychain: {
        retrieve: (key: string) => stateStore.get(`kc:${key}`),
        store: (key: string, value: unknown) => stateStore.set(`kc:${key}`, value),
      },
    }),
  };

  // Paperback 0.9 Application shim
  const defaultMgr = createRequestManager();
  const Application = {
    async scheduleRequest(req: PBRequest): Promise<[PBResponse, Uint8Array]> {
      const res = await defaultMgr.schedule(req);
      return [res, res.rawData];
    },
    getState: (key: string) => stateStore.get(key),
    setState: (value: unknown, key: string) => stateStore.set(key, value),
    arrayBufferToUTF8String(buf: Uint8Array | ArrayBuffer): string {
      const arr = buf instanceof Uint8Array ? buf : new Uint8Array(buf);
      return new TextDecoder().decode(arr);
    },
  };

  return { App, Application };
}

interface EvaluatedPaperbackInstance {
  getSearchResults?: (
    query: { title?: string; includedTags?: unknown[]; excludedTags?: unknown[] },
    metadata: unknown
  ) => Promise<{ results?: unknown[]; metadata?: unknown }>;
  getHomePageSections?: (sectionCallback: (section: unknown) => void) => Promise<void>;
  getMangaDetails?: (mangaId: string) => Promise<Record<string, unknown>>;
  getChapters?: (mangaId: string) => Promise<Record<string, unknown>[]>;
  getChapterDetails?: (mangaId: string, chapterId: string) => Promise<Record<string, unknown>>;
  requestManager?: { interceptor?: PBInterceptor };
}

/**
 * Evaluates a Paperback 0.8/0.9 `source.js` bundle inside an isolated JS scope
 * and returns a ready-to-call Source instance.
 */
export function instantiatePaperbackSource(
  sourceId: string,
  sourceJs: string,
  stateAdapter?: PaperbackStateAdapter
): EvaluatedPaperbackInstance {
  const { App, Application } = createPaperbackAppHost(stateAdapter);

  const sandboxWindow: Record<string, unknown> = {
    Sources: {},
    App,
    Application,
    cheerio: cheerioShim,
  };
  const moduleObj: { exports: Record<string, unknown> } = { exports: {} };

  const runner = new Function(
    'window',
    'globalThis',
    'self',
    'App',
    'Application',
    'cheerio',
    'module',
    'exports',
    'Sources',
    sourceJs
  );

  runner(
    sandboxWindow,
    sandboxWindow,
    sandboxWindow,
    App,
    Application,
    cheerioShim,
    moduleObj,
    moduleObj.exports,
    sandboxWindow.Sources
  );

  const sourcesMap = (sandboxWindow.Sources ?? {}) as Record<string, unknown>;
  let candidate =
    sourcesMap[sourceId] ??
    moduleObj.exports[sourceId] ??
    moduleObj.exports.default ??
    Object.values(sourcesMap)[0] ??
    Object.values(moduleObj.exports)[0];

  if (!candidate) {
    throw new Error(`Paperback extension "${sourceId}" did not export a Source class.`);
  }

  if (typeof candidate === 'function') {
    const SourceCtor = candidate as new (cheerio: typeof cheerioShim) => EvaluatedPaperbackInstance;
    candidate = new SourceCtor(cheerioShim);
  }

  return candidate as EvaluatedPaperbackInstance;
}

function mapPartialMangaToSeries(
  installed: InstalledPaperbackSource,
  raw: Record<string, unknown>
): RemoteSeriesItem | null {
  const mangaId = String(raw.mangaId ?? raw.id ?? '').trim();
  const title = String(raw.title ?? (Array.isArray(raw.titles) ? raw.titles[0] : '') ?? '').trim();
  if (!mangaId || !title) return null;

  return {
    sourceType: 'paperback',
    sourceId: `${installed.id}::${mangaId}`,
    title,
    publisher: installed.name,
    author: typeof raw.subtitle === 'string' ? raw.subtitle : null,
    description: typeof raw.desc === 'string' ? raw.desc : null,
    coverUrl: typeof raw.image === 'string' ? raw.image : null,
    language: 'en',
    readingDirection: 'ltr',
    feedUrl: mangaId,
  };
}

export async function searchPaperbackExtension(
  installed: InstalledPaperbackSource,
  query: string,
  stateAdapter?: PaperbackStateAdapter
): Promise<RemoteSeriesItem[]> {
  const instance = instantiatePaperbackSource(installed.sourceId, installed.sourceJs, stateAdapter);
  const items: RemoteSeriesItem[] = [];
  const seen = new Set<string>();

  const pushRaw = (raw: unknown) => {
    if (!raw || typeof raw !== 'object') return;
    const mapped = mapPartialMangaToSeries(installed, raw as Record<string, unknown>);
    if (mapped && !seen.has(mapped.sourceId)) {
      seen.add(mapped.sourceId);
      items.push(mapped);
    }
  };

  if (query.trim().length > 0 && instance.getSearchResults) {
    const res = await instance.getSearchResults(
      { title: query.trim(), includedTags: [], excludedTags: [] },
      undefined
    );
    for (const r of res?.results ?? []) pushRaw(r);
    return items;
  }

  // Empty query -> load home page sections first, fallback to empty search
  if (instance.getHomePageSections) {
    await instance.getHomePageSections((section) => {
      const sec = section as { items?: unknown[] };
      for (const it of sec?.items ?? []) pushRaw(it);
    });
  }

  if (items.length === 0 && instance.getSearchResults) {
    const res = await instance.getSearchResults(
      { title: '', includedTags: [], excludedTags: [] },
      undefined
    );
    for (const r of res?.results ?? []) pushRaw(r);
  }

  return items;
}

export async function listPaperbackExtensionIssues(
  installed: InstalledPaperbackSource,
  mangaId: string,
  stateAdapter?: PaperbackStateAdapter
): Promise<RemoteIssueItem[]> {
  const instance = instantiatePaperbackSource(installed.sourceId, installed.sourceJs, stateAdapter);
  if (!instance.getChapters) {
    throw new Error(`Extension "${installed.name}" does not implement getChapters.`);
  }

  const rawChapters = await instance.getChapters(mangaId);
  return (rawChapters ?? []).map((ch, idx) => {
    const chapterId = String(ch.id ?? ch.chapterId ?? idx);
    const chapNum =
      typeof ch.chapNum === 'number'
        ? ch.chapNum
        : typeof ch.chapNum === 'string' && ch.chapNum.trim() !== ''
          ? parseFloat(ch.chapNum)
          : idx + 1;
    const name = typeof ch.name === 'string' && ch.name.trim() ? ch.name.trim() : `#${chapNum}`;
    const lang: ComicLanguage = normalizeLanguageCode(
      typeof ch.langCode === 'string'
        ? ch.langCode
        : typeof ch.languageCode === 'string'
          ? ch.languageCode
          : 'en'
    );

    return {
      sourceType: 'paperback',
      sourceIssueId: `${installed.id}::${mangaId}::${chapterId}`,
      seriesSourceId: `${installed.id}::${mangaId}`,
      title: name,
      issueNumber: Number.isFinite(chapNum) ? chapNum : idx + 1,
      volume: ch.volume !== undefined && ch.volume !== null ? String(ch.volume) : null,
      language: lang,
      fileFormat: 'images',
    };
  });
}

export async function resolvePaperbackChapterPages(
  installed: InstalledPaperbackSource,
  mangaId: string,
  chapterId: string,
  stateAdapter?: PaperbackStateAdapter
): Promise<{ pages: string[]; headers: Record<string, string> }> {
  const instance = instantiatePaperbackSource(installed.sourceId, installed.sourceJs, stateAdapter);
  if (!instance.getChapterDetails) {
    throw new Error(`Extension "${installed.name}" does not implement getChapterDetails.`);
  }

  const details = await instance.getChapterDetails(mangaId, chapterId);
  const rawPages = Array.isArray(details?.pages) ? (details.pages as string[]) : [];

  const headers: Record<string, string> = {
    'User-Agent': DEFAULT_UA,
  };
  if (installed.websiteBaseURL) {
    headers.Referer = installed.websiteBaseURL.endsWith('/')
      ? installed.websiteBaseURL
      : `${installed.websiteBaseURL}/`;
  }

  // Ask the extension's request interceptor (if any) for custom image headers (Referer/Cookies)
  if (rawPages.length > 0 && instance.requestManager?.interceptor?.interceptRequest) {
    try {
      const intercepted = await instance.requestManager.interceptor.interceptRequest({
        url: rawPages[0],
        method: 'GET',
        headers: { ...headers },
      });
      if (intercepted?.headers) {
        Object.assign(headers, intercepted.headers);
      }
    } catch {
      // Keep default Referer / UA headers
    }
  }

  return { pages: rawPages, headers };
}
