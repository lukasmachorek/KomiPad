import { create } from 'zustand';
import {
  deleteSeriesRecord,
  listContinueReading,
  listIssuesBySeries,
  listSeriesWithStats,
} from '@/db/repositories';
import { deleteIssueLocalData } from '@/services/storage/paths';
import { ComicLanguage, Issue, SeriesWithStats } from '@/types/models';

export interface ContinueReadingItem extends Issue {
  seriesTitle: string;
  seriesLanguage: ComicLanguage;
}

interface LibraryState {
  series: SeriesWithStats[];
  continueReading: ContinueReadingItem[];
  loading: boolean;
  refresh: () => Promise<void>;
  deleteSeriesWithFiles: (seriesId: string) => Promise<void>;
}

export const useLibraryStore = create<LibraryState>((set) => ({
  series: [],
  continueReading: [],
  loading: false,

  refresh: async () => {
    set({ loading: true });
    try {
      const [series, continueReading] = await Promise.all([
        listSeriesWithStats(),
        listContinueReading(10),
      ]);
      set({ series, continueReading, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  deleteSeriesWithFiles: async (seriesId: string) => {
    const issues = await listIssuesBySeries(seriesId);
    for (const issue of issues) {
      deleteIssueLocalData(issue.id);
    }
    await deleteSeriesRecord(seriesId);
    const [series, continueReading] = await Promise.all([
      listSeriesWithStats(),
      listContinueReading(10),
    ]);
    set({ series, continueReading });
  },
}));
