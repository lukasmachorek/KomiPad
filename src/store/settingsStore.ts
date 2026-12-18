import { create } from 'zustand';
import { getSettingValue, setSettingValue } from '@/db/database';
import { AppLanguage, ContentLanguageFilter, setAppLanguage } from '@/i18n';
import { ThemeMode } from '@/theme/tokens';
import { ReadingDirection, VisualFilter } from '@/types/models';

export interface AppSettings {
  appLanguage: AppLanguage;
  contentLanguage: ContentLanguageFilter;
  themeMode: ThemeMode;
  defaultReadingDirection: ReadingDirection;
  autoSpreadLandscape: boolean;
  coverSoloInSpread: boolean;
  soundEffectsEnabled: boolean;
  hapticsEnabled: boolean;
  guidedSpotlightEnabled: boolean;
  defaultFilter: VisualFilter;
}

const DEFAULT_SETTINGS: AppSettings = {
  appLanguage: 'cs',
  contentLanguage: 'all',
  themeMode: 'dark',
  defaultReadingDirection: 'ltr', // Western / Marvel default
  autoSpreadLandscape: true,
  coverSoloInSpread: true,
  soundEffectsEnabled: true,
  hapticsEnabled: true,
  guidedSpotlightEnabled: true,
  defaultFilter: 'normal',
};

const SETTINGS_KEY = 'app_settings_v1';

interface SettingsState extends AppSettings {
  hydrated: boolean;
  hydrate: () => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<void>;
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  ...DEFAULT_SETTINGS,
  hydrated: false,

  hydrate: async () => {
    try {
      const raw = await getSettingValue(SETTINGS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<AppSettings>;
        const merged: AppSettings = { ...DEFAULT_SETTINGS, ...parsed };
        setAppLanguage(merged.appLanguage);
        set({ ...merged, hydrated: true });
        return;
      }
    } catch {
      // Fallback to defaults if storage isn't ready
    }
    setAppLanguage(DEFAULT_SETTINGS.appLanguage);
    set({ hydrated: true });
  },

  updateSettings: async (patch) => {
    const current = get();
    const next: AppSettings = {
      appLanguage: patch.appLanguage ?? current.appLanguage,
      contentLanguage: patch.contentLanguage ?? current.contentLanguage,
      themeMode: patch.themeMode ?? current.themeMode,
      defaultReadingDirection: patch.defaultReadingDirection ?? current.defaultReadingDirection,
      autoSpreadLandscape: patch.autoSpreadLandscape ?? current.autoSpreadLandscape,
      coverSoloInSpread: patch.coverSoloInSpread ?? current.coverSoloInSpread,
      soundEffectsEnabled: patch.soundEffectsEnabled ?? current.soundEffectsEnabled,
      hapticsEnabled: patch.hapticsEnabled ?? current.hapticsEnabled,
      guidedSpotlightEnabled: patch.guidedSpotlightEnabled ?? current.guidedSpotlightEnabled,
      defaultFilter: patch.defaultFilter ?? current.defaultFilter,
    };
    if (patch.appLanguage) {
      setAppLanguage(patch.appLanguage);
    }
    set(next);
    try {
      await setSettingValue(SETTINGS_KEY, JSON.stringify(next));
    } catch {
      // Non-fatal persistence error
    }
  },
}));
