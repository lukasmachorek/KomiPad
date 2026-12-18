import * as DocumentPicker from 'expo-document-picker';
import { File } from 'expo-file-system';
import { generateId } from '@/db/database';
import {
  createOrUpdateIssue,
  findOrCreateSeries,
  updateSeriesCover,
} from '@/db/repositories';
import { getSeriesCoverFile } from '@/services/storage/paths';
import { Issue, Series } from '@/types/models';
import { extractComicArchiveToIssueDir } from './archiveExtractor';
import { buildComicDescriptor } from './comicInfoParser';
import { getFileExtension } from './naturalSort';

export interface ImportSummary {
  importedCount: number;
  failedFiles: { name: string; error: string }[];
  seriesTouched: Series[];
  issuesCreated: Issue[];
}

export async function importSingleLocalFile(
  fileUri: string,
  fileName: string
): Promise<{ series: Series; issue: Issue }> {
  const issueId = generateId('iss');
  const extracted = await extractComicArchiveToIssueDir(fileUri, issueId, fileName);
  const descriptor = buildComicDescriptor(fileName, extracted.comicInfoXml);

  const series = await findOrCreateSeries({
    title: descriptor.seriesTitle,
    publisher: descriptor.publisher,
    author: descriptor.author,
    description: descriptor.description,
    language: descriptor.language,
    readingDirection: descriptor.readingDirection,
    sourceType: 'local',
  });

  // Copy first page as persistent series cover if not set yet
  let seriesCoverUri = series.coverPath;
  if (!seriesCoverUri && extracted.coverUri) {
    const ext = getFileExtension(extracted.coverUri) || 'jpg';
    const coverDest = getSeriesCoverFile(series.id, ext);
    if (coverDest.exists) coverDest.delete();
    new File(extracted.coverUri).copy(coverDest);
    seriesCoverUri = coverDest.uri;
    await updateSeriesCover(series.id, seriesCoverUri);
  }

  const issue = await createOrUpdateIssue({
    id: issueId,
    seriesId: series.id,
    title: descriptor.issueTitle,
    issueNumber: descriptor.issueNumber,
    volume: descriptor.volume,
    pageCount: extracted.pageUris.length,
    downloadStatus: 'downloaded',
    localDir: extracted.pagesDirUri,
    fileFormat: extracted.format,
    fileSizeBytes: extracted.totalSizeBytes,
    comicInfoJson: descriptor.comicInfo ? JSON.stringify(descriptor.comicInfo) : null,
    coverPath: extracted.coverUri,
  });

  return { series: { ...series, coverPath: seriesCoverUri }, issue };
}

export async function pickAndImportLocalComics(): Promise<ImportSummary | null> {
  const result = await DocumentPicker.getDocumentAsync({
    type: [
      'application/pdf',
      'application/zip',
      'application/x-cbz',
      'application/vnd.comicbook+zip',
      'application/x-cbr',
      'application/vnd.comicbook-rar',
      'application/octet-stream',
      '*/*',
    ],
    multiple: true,
    copyToCacheDirectory: true,
  });

  if (result.canceled || !result.assets || result.assets.length === 0) {
    return null;
  }

  const summary: ImportSummary = {
    importedCount: 0,
    failedFiles: [],
    seriesTouched: [],
    issuesCreated: [],
  };

  const seenSeries = new Set<string>();

  for (const asset of result.assets) {
    try {
      const { series, issue } = await importSingleLocalFile(asset.uri, asset.name);
      summary.importedCount += 1;
      summary.issuesCreated.push(issue);
      if (!seenSeries.has(series.id)) {
        seenSeries.add(series.id);
        summary.seriesTouched.push(series);
      }
    } catch (err) {
      summary.failedFiles.push({
        name: asset.name,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }

  return summary;
}
