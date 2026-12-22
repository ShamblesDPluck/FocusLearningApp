import { create } from 'zustand';
import { api, extractErrorMessage } from '@/lib/api';
import {
  DEFAULT_UI_SETTINGS,
  normalizeSettings,
  type AppSettings,
  type DeepPartial,
} from '@/lib/settings';
import { applyAppearance } from '@/lib/theme';

interface SettingsState {
  settings: AppSettings;
  loaded: boolean;
  loading: boolean;
  error: string | null;
  load: () => Promise<void>;
  update: (patch: DeepPartial<AppSettings> | Record<string, unknown>) => Promise<AppSettings>;
  reset: (category?: string) => Promise<void>;
  applyLocal: (settings: AppSettings) => void;
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: structuredClone(DEFAULT_UI_SETTINGS),
  loaded: false,
  loading: false,
  error: null,

  applyLocal: (settings) => {
    applyAppearance(settings.appearance);
    set({ settings });
  },

  load: async () => {
    if (get().loading) return;
    set({ loading: true, error: null });
    try {
      const raw = await api.get<unknown>('/settings');
      const settings = normalizeSettings(raw);
      applyAppearance(settings.appearance);
      set({ settings, loaded: true, loading: false, error: null });
    } catch (error) {
      applyAppearance(get().settings.appearance);
      set({ loading: false, error: extractErrorMessage(error) });
    }
  },

  update: async (patch) => {
    const previous = get().settings;
    const optimistic = normalizeSettings(
      patch && typeof patch === 'object' && !Array.isArray(patch) && Object.keys(patch).length > 0
        ? mergePatch(previous, patch as Record<string, unknown>)
        : previous,
    );
    applyAppearance(optimistic.appearance);
    set({ settings: optimistic });
    try {
      const raw = await api.put<unknown>('/settings', patch);
      const settings = normalizeSettings(raw);
      applyAppearance(settings.appearance);
      set({ settings, loaded: true, error: null });
      return settings;
    } catch (error) {
      applyAppearance(previous.appearance);
      set({ settings: previous });
      throw error;
    }
  },

  reset: async (category) => {
    try {
      const raw = await api.post<unknown>('/settings/reset', category ? { category } : {});
      const settings = normalizeSettings(raw);
      applyAppearance(settings.appearance);
      set({ settings, loaded: true });
    } catch (error) {
      set({ error: extractErrorMessage(error) });
      throw error;
    }
  },
}));

function mergePatch(base: AppSettings, patch: Record<string, unknown>): AppSettings {
  return normalizeSettings({ ...base, ...patch });
}

/** Praktischer Hook für Komponenten, die nur Einstellungen lesen. */
export function useSettings(): AppSettings {
  return useSettingsStore((state) => state.settings);
}

export function useUpdateSettings(): SettingsState['update'] {
  return useSettingsStore((state) => state.update);
}
