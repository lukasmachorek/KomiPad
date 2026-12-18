export interface PaperbackManifestSource {
  id: string;
  name: string;
  version: string;
  author: string;
  description: string;
  websiteBaseURL: string | null;
  iconUrl: string | null;
  sourceJsUrl: string;
  languages: string[];
}

export interface PaperbackManifest {
  repoName: string;
  baseUrl: string;
  sources: PaperbackManifestSource[];
}

interface RawManifestEntry {
  id?: string;
  name?: string;
  version?: string;
  author?: string;
  desc?: string;
  description?: string;
  icon?: string;
  websiteBaseURL?: string;
  website?: string;
  url?: string;
  sourceLanguages?: string[];
  language?: string;
}

interface RawVersioningJson {
  repository?: { name?: string; description?: string };
  name?: string;
  sources?: RawManifestEntry[];
  extensions?: RawManifestEntry[];
}

/**
 * Generates candidate `versioning.json` URLs for any user-supplied Paperback repo URL,
 * including direct versioning.json links, GitHub Pages base URLs, and github.com repo URLs.
 */
export function buildManifestCandidateUrls(rawUrl: string): string[] {
  const cleaned = rawUrl.trim().replace(/\/+$/, '');
  if (!cleaned) return [];

  if (/versioning\.json$/i.test(cleaned)) {
    return [cleaned];
  }

  // Handle standard github.com/<owner>/<repo> URLs by checking GitHub Pages & gh-pages raw hosts
  const ghMatch = cleaned.match(/^https?:\/\/github\.com\/([^/]+)\/([^/#?]+)/i);
  if (ghMatch) {
    const owner = ghMatch[1];
    const repo = ghMatch[2].replace(/\.git$/i, '');
    return [
      `https://${owner}.github.io/${repo}/0.8/versioning.json`,
      `https://${owner}.github.io/${repo}/versioning.json`,
      `https://${owner}.github.io/${repo}/0.9/versioning.json`,
      `https://raw.githubusercontent.com/${owner}/${repo}/gh-pages/0.8/versioning.json`,
      `https://raw.githubusercontent.com/${owner}/${repo}/gh-pages/versioning.json`,
      `https://raw.githubusercontent.com/${owner}/${repo}/main/versioning.json`,
    ];
  }

  return [
    `${cleaned}/versioning.json`,
    `${cleaned}/0.8/versioning.json`,
    `${cleaned}/0.9/versioning.json`,
  ];
}

function resolveUrl(baseUrl: string, relativeOrAbs: string): string {
  if (/^https?:\/\//i.test(relativeOrAbs)) return relativeOrAbs;
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl : `${baseUrl}/`;
  try {
    return new URL(relativeOrAbs, normalizedBase).toString();
  } catch {
    return `${normalizedBase}${relativeOrAbs.replace(/^\/+/, '')}`;
  }
}

export function parsePaperbackManifest(
  payload: RawVersioningJson,
  manifestUrl: string
): PaperbackManifest {
  const baseUrl = manifestUrl.replace(/\/versioning\.json$/i, '');
  const rawList = payload.sources ?? payload.extensions ?? [];

  const sources: PaperbackManifestSource[] = [];
  for (const item of rawList) {
    if (!item.id || !item.name) continue;
    const id = String(item.id);
    const sourceJsUrl = item.url
      ? resolveUrl(baseUrl, item.url)
      : `${baseUrl}/${encodeURIComponent(id)}/source.js`;
    const iconUrl = item.icon
      ? item.icon.includes('/') || /^https?:\/\//i.test(item.icon)
        ? resolveUrl(baseUrl, item.icon)
        : `${baseUrl}/${encodeURIComponent(id)}/includes/${item.icon}`
      : null;

    const langs = item.sourceLanguages
      ? item.sourceLanguages
      : item.language
        ? [item.language]
        : ['en'];

    sources.push({
      id,
      name: String(item.name),
      version: String(item.version ?? '1.0.0'),
      author: String(item.author ?? 'Unknown'),
      description: String(item.desc ?? item.description ?? ''),
      websiteBaseURL: item.websiteBaseURL ?? item.website ?? null,
      iconUrl,
      sourceJsUrl,
      languages: langs,
    });
  }

  return {
    repoName: payload.repository?.name || payload.name || baseUrl.replace(/^https?:\/\//, ''),
    baseUrl,
    sources,
  };
}

export async function fetchPaperbackRepositoryManifest(rawUrl: string): Promise<PaperbackManifest> {
  const candidates = buildManifestCandidateUrls(rawUrl);
  if (candidates.length === 0) {
    throw new Error('Invalid repository URL.');
  }

  let lastError = 'Manifest not found';
  for (const candidateUrl of candidates) {
    try {
      const res = await fetch(candidateUrl, {
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) {
        lastError = `HTTP ${res.status} for ${candidateUrl}`;
        continue;
      }
      const text = await res.text();
      const parsed = JSON.parse(text) as RawVersioningJson;
      if (Array.isArray(parsed.sources) || Array.isArray(parsed.extensions)) {
        return parsePaperbackManifest(parsed, candidateUrl);
      }
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
    }
  }

  throw new Error(`Could not load Paperback versioning.json (${lastError})`);
}

export async function fetchPaperbackSourceScript(sourceJsUrl: string): Promise<string> {
  const res = await fetch(sourceJsUrl, {
    headers: { Accept: 'application/javascript, text/javascript, text/plain' },
  });
  if (!res.ok) {
    throw new Error(`Failed to download extension script (${res.status})`);
  }
  return res.text();
}
