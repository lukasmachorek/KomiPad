const IMAGE_EXTENSIONS = new Set(['jpg', 'jpeg', 'png', 'webp', 'gif', 'bmp']);

const IGNORED_SEGMENTS = new Set(['__MACOSX', '.DS_Store', 'Thumbs.db', 'desktop.ini']);

export function getFileExtension(path: string): string {
  const clean = path.split('?')[0];
  const lastDot = clean.lastIndexOf('.');
  if (lastDot < 0) return '';
  return clean.slice(lastDot + 1).toLowerCase();
}

export function isComicImagePath(path: string): boolean {
  const normalized = path.replace(/\\/g, '/');
  const segments = normalized.split('/').filter(Boolean);
  if (segments.length === 0) return false;
  for (const seg of segments) {
    if (IGNORED_SEGMENTS.has(seg) || seg.startsWith('._')) {
      return false;
    }
  }
  const ext = getFileExtension(segments[segments.length - 1]);
  return IMAGE_EXTENSIONS.has(ext);
}

export function isComicInfoXmlPath(path: string): boolean {
  const normalized = path.replace(/\\/g, '/');
  const base = normalized.split('/').pop()?.toLowerCase() ?? '';
  return base === 'comicinfo.xml';
}

const naturalCollator = new Intl.Collator(undefined, {
  numeric: true,
  sensitivity: 'base',
});

export function naturalCompare(a: string, b: string): number {
  return naturalCollator.compare(a, b);
}

export function sortComicPagePaths(paths: string[]): string[] {
  return paths.filter(isComicImagePath).sort(naturalCompare);
}
