import { Directory, File } from 'expo-file-system';
import { strFromU8, unzipSync } from 'fflate';
import { KomiPadNative } from 'komipad-native';
import { ComicFileFormat } from '@/types/models';
import {
  calculateDirectorySize,
  ensureFileScheme,
  getIssuePagesDir,
  getTempDir,
  sanitizePathSegment,
  stripFileScheme,
} from '@/services/storage/paths';
import {
  getFileExtension,
  isComicImagePath,
  isComicInfoXmlPath,
  sortComicPagePaths,
} from './naturalSort';

export interface ExtractedArchiveResult {
  format: ComicFileFormat;
  pagesDirUri: string;
  pageUris: string[];
  coverUri: string | null;
  comicInfoXml: string | null;
  totalSizeBytes: number;
}

/**
 * Inspects file magic bytes to accurately detect ZIP/CBZ, RAR/CBR, or PDF
 * even when a file extension is mislabeled (common with ZIPs renamed to .cbr).
 */
export function detectFormatFromMagicBytes(
  headerBytes: Uint8Array,
  filenameHint?: string
): ComicFileFormat {
  if (headerBytes.length >= 4) {
    // ZIP: 50 4B 03 04 ("PK\x03\x04") or empty/spanned ZIP
    if (headerBytes[0] === 0x50 && headerBytes[1] === 0x4b) {
      return 'cbz';
    }
    // PDF: 25 50 44 46 ("%PDF")
    if (
      headerBytes[0] === 0x25 &&
      headerBytes[1] === 0x50 &&
      headerBytes[2] === 0x44 &&
      headerBytes[3] === 0x46
    ) {
      return 'pdf';
    }
    // RAR4 / RAR5: 52 61 72 21 ("Rar!")
    if (
      headerBytes[0] === 0x52 &&
      headerBytes[1] === 0x61 &&
      headerBytes[2] === 0x72 &&
      headerBytes[3] === 0x21
    ) {
      return 'cbr';
    }
  }

  const ext = filenameHint ? getFileExtension(filenameHint) : '';
  if (ext === 'pdf') return 'pdf';
  if (ext === 'cbr' || ext === 'rar') return 'cbr';
  return 'cbz';
}

/**
 * Pure TypeScript ZIP/CBZ extraction using fflate.
 * Used as a fallback outside iPadOS native builds and in automated Jest tests.
 */
export function extractCbzBytesInMemory(zipBytes: Uint8Array): {
  pages: { name: string; bytes: Uint8Array }[];
  comicInfoXml: string | null;
} {
  const entries = unzipSync(zipBytes);
  const allPaths = Object.keys(entries);
  const sortedImages = sortComicPagePaths(allPaths);

  let comicInfoXml: string | null = null;
  for (const path of allPaths) {
    if (isComicInfoXmlPath(path)) {
      comicInfoXml = strFromU8(entries[path]);
      break;
    }
  }

  const pages = sortedImages.map((path) => ({
    name: path,
    bytes: entries[path],
  }));

  return { pages, comicInfoXml };
}

export async function extractComicArchiveToIssueDir(
  sourceUri: string,
  issueId: string,
  filenameHint?: string
): Promise<ExtractedArchiveResult> {
  const sourceFile = new File(sourceUri);
  const bytes = await sourceFile.bytes();
  const format = detectFormatFromMagicBytes(bytes.subarray(0, 8), filenameHint ?? sourceUri);

  const pagesDir = getIssuePagesDir(issueId);
  if (pagesDir.exists) {
    pagesDir.delete();
  }
  pagesDir.create({ intermediates: true, idempotent: true });

  let comicInfoXml: string | null = null;
  const pageUris: string[] = [];

  if (format === 'pdf') {
    const renderedPaths = await KomiPadNative.renderPdfToImages(
      stripFileScheme(sourceUri),
      stripFileScheme(pagesDir.uri),
      2048
    );
    for (const p of sortComicPagePaths(renderedPaths)) {
      pageUris.push(ensureFileScheme(p));
    }
  } else if (format === 'cbr') {
    const tempExtractDir = new Directory(getTempDir(), `rar_${sanitizePathSegment(issueId)}`);
    if (tempExtractDir.exists) tempExtractDir.delete();
    tempExtractDir.create({ intermediates: true, idempotent: true });

    try {
      const extracted = await KomiPadNative.extractRar(
        stripFileScheme(sourceUri),
        stripFileScheme(tempExtractDir.uri)
      );
      const xmlPath = extracted.find(isComicInfoXmlPath);
      if (xmlPath) {
        const xmlFile = new File(ensureFileScheme(xmlPath));
        comicInfoXml = await xmlFile.text();
      }
      const sortedImages = sortComicPagePaths(extracted);
      for (let i = 0; i < sortedImages.length; i++) {
        const ext = getFileExtension(sortedImages[i]) || 'jpg';
        const target = new File(pagesDir, `${String(i + 1).padStart(4, '0')}.${ext}`);
        const src = new File(ensureFileScheme(sortedImages[i]));
        src.copy(target);
        pageUris.push(target.uri);
      }
    } finally {
      if (tempExtractDir.exists) tempExtractDir.delete();
    }
  } else {
    // CBZ / ZIP: prefer native ZIPFoundation on iPadOS for minimal JS RAM overhead
    if (KomiPadNative.isAvailable()) {
      const tempExtractDir = new Directory(getTempDir(), `zip_${sanitizePathSegment(issueId)}`);
      if (tempExtractDir.exists) tempExtractDir.delete();
      tempExtractDir.create({ intermediates: true, idempotent: true });
      try {
        const extracted = await KomiPadNative.extractZip(
          stripFileScheme(sourceUri),
          stripFileScheme(tempExtractDir.uri)
        );
        const xmlPath = extracted.find(isComicInfoXmlPath);
        if (xmlPath) {
          const xmlFile = new File(ensureFileScheme(xmlPath));
          comicInfoXml = await xmlFile.text();
        }
        const sortedImages = sortComicPagePaths(extracted);
        for (let i = 0; i < sortedImages.length; i++) {
          const ext = getFileExtension(sortedImages[i]) || 'jpg';
          const target = new File(pagesDir, `${String(i + 1).padStart(4, '0')}.${ext}`);
          const src = new File(ensureFileScheme(sortedImages[i]));
          src.copy(target);
          pageUris.push(target.uri);
        }
      } finally {
        if (tempExtractDir.exists) tempExtractDir.delete();
      }
    } else {
      const unpacked = extractCbzBytesInMemory(bytes);
      comicInfoXml = unpacked.comicInfoXml;
      for (let i = 0; i < unpacked.pages.length; i++) {
        const page = unpacked.pages[i];
        const ext = getFileExtension(page.name) || 'jpg';
        const target = new File(pagesDir, `${String(i + 1).padStart(4, '0')}.${ext}`);
        target.create({ overwrite: true });
        target.write(page.bytes);
        pageUris.push(target.uri);
      }
    }
  }

  if (pageUris.length === 0) {
    throw new Error('Archive contains no readable comic pages.');
  }

  const totalSizeBytes = calculateDirectorySize(pagesDir);

  return {
    format,
    pagesDirUri: pagesDir.uri,
    pageUris,
    coverUri: pageUris[0] ?? null,
    comicInfoXml,
    totalSizeBytes,
  };
}

export function listExtractedPagesForIssue(localDirUri: string | null): string[] {
  if (!localDirUri) return [];
  const dir = new Directory(localDirUri);
  if (!dir.exists) return [];
  const uris: string[] = [];
  for (const entry of dir.list()) {
    if (entry instanceof File && isComicImagePath(entry.uri)) {
      uris.push(entry.uri);
    }
  }
  return sortComicPagePaths(uris);
}
