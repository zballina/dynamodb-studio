import { create } from "zustand";
import { DEFAULT_SETTINGS, ItemEditorMode, ScanConfirmationMode, StudioSettings } from "../types/settings";

interface SettingsState {
  settings: StudioSettings;
  isDark: boolean;
  updateSettings: (partial: Partial<StudioSettings>) => void;
  setTheme: (theme: "dark" | "light" | "system") => void;
  setDefaultPageSize: (size: number) => void;
  setScanConfirmationMode: (mode: ScanConfirmationMode) => void;
  setDefaultItemEditorMode: (mode: ItemEditorMode) => void;
  setAutoRun: (enabled: boolean) => void;
  applyTheme: () => void;
}

const STORAGE_KEY = "dynamodb_studio_settings";

function loadInitialSettings(): StudioSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
    }
  } catch (_) {}
  return DEFAULT_SETTINGS;
}

function computeIsDark(theme: "dark" | "light" | "system"): boolean {
  if (theme === "dark") return true;
  if (theme === "light") return false;
  return window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

export const useSettingsStore = create<SettingsState>((set, get) => {
  const initialSettings = loadInitialSettings();
  const initialDark = computeIsDark(initialSettings.theme);

  // Apply immediately to document
  if (typeof document !== "undefined") {
    if (initialDark) {
      document.documentElement.classList.add("dark");
      document.documentElement.classList.remove("light");
      document.documentElement.style.colorScheme = "dark";
    } else {
      document.documentElement.classList.add("light");
      document.documentElement.classList.remove("dark");
      document.documentElement.style.colorScheme = "light";
    }
  }

  return {
    settings: initialSettings,
    isDark: initialDark,

    applyTheme: () => {
      const dark = computeIsDark(get().settings.theme);
      set({ isDark: dark });
      if (dark) {
        document.documentElement.classList.add("dark");
        document.documentElement.classList.remove("light");
        document.documentElement.style.colorScheme = "dark";
      } else {
        document.documentElement.classList.add("light");
        document.documentElement.classList.remove("dark");
        document.documentElement.style.colorScheme = "light";
      }
    },

    updateSettings: (partial: Partial<StudioSettings>) => {
      const updated = { ...get().settings, ...partial };
      set({ settings: updated });
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(updated));
      } catch (_) {}
      get().applyTheme();
    },

    setTheme: (theme: "dark" | "light" | "system") => {
      get().updateSettings({ theme });
    },

    setDefaultPageSize: (size: number) => {
      get().updateSettings({ defaultPageSize: Math.max(1, Math.min(500, size)) });
    },

    setScanConfirmationMode: (mode: ScanConfirmationMode) => {
      get().updateSettings({ scanConfirmationMode: mode });
    },

    setDefaultItemEditorMode: (mode: ItemEditorMode) => {
      get().updateSettings({ defaultItemEditorMode: mode });
    },

    setAutoRun: (enabled: boolean) => {
      get().updateSettings({ autoRunOnTableOpen: enabled });
    },
  };
});
