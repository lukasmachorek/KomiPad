import { create } from 'zustand';
import { File } from 'expo-file-system';
import { generateId } from '@/db/database';
import {
  createOrUpdateIssue,
  createSqlitePaperbackStateAdapter,
  findOrCreateSeries,
  getInstalledPaperbackSourceById,
  updateIssueDownloadState,
  updateSeriesCover,
} from '@/db/repositories';
import { resolvePaperbackChapterPages } from '@/services/paperback/runtime';
import { extractComicArchiveToIssueDir } from '@/services/archive/archiveExtractor';
import { getFileExtension } from '@/services/archive/naturalSort';
import {
  calculateDirectorySize,
  getIssuePagesDir,
  getSeriesCoverFile,
  getTempDir,
  sanitizePathSegment,
} from '@/services/storage/paths';
import { resolveMangaDexChapterPages } from '@/services/sources/mangadexSource';
import { RemoteIssueItem, RemoteSeriesItem } from '@/services/sources/types';
import { useLibraryStore } from '@/store/libraryStore';
import { DownloadStatus } from '@/types/models';

export interface DownloadTask {
  id: string;
  series: RemoteSeriesItem;
  issue: RemoteIssueItem;
  localSeriesId?: string;
  localIssueId?: string;
  status: DownloadStatus;
  progress: number; // 0..1
  error?: string;
  createdAt: number;
}

interface DownloadManagerState {
  tasks: DownloadTask[];
  paused: boolean;
  enqueueIssue: (series: RemoteSeriesItem, issue: RemoteIssueItem) => string;
  enqueueSeriesBatch: (series: RemoteSeriesItem, issues: RemoteIssueItem[]) => number;
  pauseQueue: () => void;
  resumeQueue: () => void;
  cancelTask: (taskId: string) => void;
  retryTask: (taskId: string) => void;
  clearCompleted: () => void;
}

const MAX_CONCURRENT = 2;
const activeTaskIds = new Set<string>();

export const useDownloadManager = create<DownloadManagerState>((set, get) => {
  const pumpQueue = () => {
    const state = get();
    if (state.paused) return;
    if (activeTaskIds.size >= MAX_CONCURRENT) return;

    const next = state.tasks.find(
      (t) => t.status === 'queued' && !activeTaskIds.has(t.id)
    );
    if (!next) return;

    activeTaskIds.add(next.id);
    set((s) => ({
      tasks: s.tasks.map((t) =>
        t.id === next.id ? { ...t, status: 'downloading', progress: 0.02, error: undefined } : t
      ),
    }));

    void runTask(next).finally(() => {
      activeTaskIds.delete(next.id);
      void useLibraryStore.getState().refresh();
      pumpQueue();
    });

    if (activeTaskIds.size < MAX_CONCURRENT) {
      pumpQueue();
    }
  };

  const updateProgress = (taskId: string, progress: number) => {
    set((s) => ({
      tasks: s.tasks.map((t) => (t.id === taskId ? { ...t, progress } : t)),
    }));
  };

  const runTask = async (task: DownloadTask) => {
    try {
      // 1. Ensure series exists locally in SQLite
      const localSeries = await findOrCreateSeries({
        title: task.series.title,
        publisher: task.series.publisher,
        author: task.series.author,
        description: task.series.description,
        language: task.series.language,
        readingDirection: task.series.readingDirection,
        sourceType: task.series.sourceType,
        sourceId: task.series.sourceId,
      });

      // Download remote series cover once if missing
      if (!localSeries.coverPath && task.series.coverUrl) {
        try {
          const coverFile = getSeriesCoverFile(localSeries.id, 'jpg');
          const downloadedCover = await File.downloadFileAsync(
            task.series.coverUrl,
            coverFile,
            {
              idempotent: true,
              headers: task.series.authHeader
                ? { Authorization: task.series.authHeader }
                : undefined,
            }
          );
          await updateSeriesCover(localSeries.id, downloadedCover.uri);
        } catch {
          // Will fallback to first page cover after extraction
        }
      }

      // 2. Create or update local issue record
      const localIssue = await createOrUpdateIssue({
        seriesId: localSeries.id,
        title: task.issue.title,
        issueNumber: task.issue.issueNumber,
        volume: task.issue.volume ?? null,
        downloadStatus: 'downloading',
        fileFormat: task.issue.fileFormat,
        sourceUrl: task.issue.downloadUrl ?? null,
        sourceIssueId: task.issue.sourceIssueId,
      });

      set((s) => ({
        tasks: s.tasks.map((t) =>
          t.id === task.id
            ? { ...t, localSeriesId: localSeries.id, localIssueId: localIssue.id }
            : t
        ),
      }));

      // 3. Execute download strategy: image list (MangaDex / Paperback) vs archive (Internet Archive / OPDS)
      if (
        task.issue.sourceType === 'mangadex' ||
        task.issue.sourceType === 'paperback' ||
        task.issue.fileFormat === 'images'
      ) {
        let pageUrls: string[] = task.issue.pageUrls ?? [];
        let pageHeaders: Record<string, string> | undefined;

        if (pageUrls.length === 0) {
          if (task.issue.sourceType === 'paperback') {
            const [installedId, mangaId, chapterId] = task.issue.sourceIssueId.split('::');
            const installed = await getInstalledPaperbackSourceById(installedId);
            if (!installed) {
              throw new Error('Paperback extension is no longer installed.');
            }
            const resolved = await resolvePaperbackChapterPages(
              installed,
              mangaId,
              chapterId,
              createSqlitePaperbackStateAdapter(installed.id)
            );
            pageUrls = resolved.pages;
            pageHeaders = resolved.headers;
          } else {
            pageUrls = await resolveMangaDexChapterPages(task.issue.sourceIssueId);
          }
        }

        if (pageUrls.length === 0) {
          throw new Error('Chapter returned no downloadable image pages.');
        }

        const pagesDir = getIssuePagesDir(localIssue.id);
        if (pagesDir.exists) pagesDir.delete();
        pagesDir.create({ intermediates: true, idempotent: true });

        let firstPageUri: string | null = null;

        for (let i = 0; i < pageUrls.length; i++) {
          const currentState = get().tasks.find((t) => t.id === task.id);
          if (!currentState || currentState.status === 'paused') {
            return;
          }
          const ext = getFileExtension(pageUrls[i]) || 'jpg';
          const pageFile = new File(pagesDir, `${String(i + 1).padStart(4, '0')}.${ext}`);
          const saved = await File.downloadFileAsync(pageUrls[i], pageFile, {
            idempotent: true,
            headers: pageHeaders,
          });
          if (i === 0) firstPageUri = saved.uri;
          updateProgress(task.id, (i + 1) / pageUrls.length);
        }

        const totalBytes = calculateDirectorySize(pagesDir);
        await updateIssueDownloadState(
          localIssue.id,
          'downloaded',
          pagesDir.uri,
          pageUrls.length,
          totalBytes,
          firstPageUri
        );
      } else {
        if (!task.issue.downloadUrl) {
          throw new Error('Missing download URL for issue.');
        }
        const tempExt = task.issue.fileFormat === 'pdf' ? 'pdf' : task.issue.fileFormat === 'cbr' ? 'cbr' : 'cbz';
        const tempArchive = new File(
          getTempDir(),
          `${sanitizePathSegment(localIssue.id)}.${tempExt}`
        );

        updateProgress(task.id, 0.25);
        try {
          const downloadedArchive = await File.downloadFileAsync(
            task.issue.downloadUrl,
            tempArchive,
            {
              idempotent: true,
              headers: task.issue.authHeader
                ? { Authorization: task.issue.authHeader }
                : undefined,
            }
          );

          updateProgress(task.id, 0.72);
          const extracted = await extractComicArchiveToIssueDir(
            downloadedArchive.uri,
            localIssue.id,
            `${task.issue.title}.${tempExt}`
          );

          if (!localSeries.coverPath && extracted.coverUri) {
            const ext = getFileExtension(extracted.coverUri) || 'jpg';
            const coverFile = getSeriesCoverFile(localSeries.id, ext);
            if (coverFile.exists) coverFile.delete();
            new File(extracted.coverUri).copy(coverFile);
            await updateSeriesCover(localSeries.id, coverFile.uri);
          }

          await updateIssueDownloadState(
            localIssue.id,
            'downloaded',
            extracted.pagesDirUri,
            extracted.pageUris.length,
            extracted.totalSizeBytes,
            extracted.coverUri
          );
        } finally {
          if (tempArchive.exists) {
            tempArchive.delete();
          }
        }
      }

      set((s) => ({
        tasks: s.tasks.map((t) =>
          t.id === task.id ? { ...t, status: 'downloaded', progress: 1 } : t
        ),
      }));
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      const localIssueId = get().tasks.find((t) => t.id === task.id)?.localIssueId;
      if (localIssueId) {
        await updateIssueDownloadState(localIssueId, 'failed').catch(() => {});
      }
      set((s) => ({
        tasks: s.tasks.map((t) =>
          t.id === task.id ? { ...t, status: 'failed', error: msg } : t
        ),
      }));
    }
  };

  return {
    tasks: [],
    paused: false,

    enqueueIssue: (series, issue) => {
      const existing = get().tasks.find(
        (t) =>
          t.issue.sourceIssueId === issue.sourceIssueId &&
          (t.status === 'queued' || t.status === 'downloading')
      );
      if (existing) return existing.id;

      const id = generateId('dl');
      const task: DownloadTask = {
        id,
        series,
        issue,
        status: 'queued',
        progress: 0,
        createdAt: Date.now(),
      };
      set((s) => ({ tasks: [task, ...s.tasks] }));
      pumpQueue();
      return id;
    },

    enqueueSeriesBatch: (series, issues) => {
      let added = 0;
      for (const issue of issues) {
        const exists = get().tasks.some(
          (t) =>
            t.issue.sourceIssueId === issue.sourceIssueId &&
            (t.status === 'queued' || t.status === 'downloading' || t.status === 'downloaded')
        );
        if (!exists) {
          get().enqueueIssue(series, issue);
          added += 1;
        }
      }
      return added;
    },

    pauseQueue: () => set({ paused: true }),

    resumeQueue: () => {
      set({ paused: false });
      pumpQueue();
    },

    cancelTask: (taskId) => {
      set((s) => ({
        tasks: s.tasks.filter((t) => t.id !== taskId),
      }));
      pumpQueue();
    },

    retryTask: (taskId) => {
      set((s) => ({
        tasks: s.tasks.map((t) =>
          t.id === taskId ? { ...t, status: 'queued', progress: 0, error: undefined } : t
        ),
      }));
      pumpQueue();
    },

    clearCompleted: () => {
      set((s) => ({
        tasks: s.tasks.filter((t) => t.status !== 'downloaded'),
      }));
    },
  };
});
