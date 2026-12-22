import { getDb } from '../db';
import { nowIso, safeJson } from '../lib/time';

export interface PomodoroConfig {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  rounds: number;
  autoStart: boolean;
}

export const DEFAULT_SETTINGS = {
  general: {
    startPage: '/',
    weekStartsOn: 1,
    confirmDelete: true,
    onboardingDone: false,
  },
  profile: {
    name: 'Lernender',
    avatar: '',
    title: 'Fokus-Neuling',
  },
  appearance: {
    theme: 'dark' as 'dark' | 'light' | 'amoled',
    accent: '#818CF8',
    colorScheme: 'indigo',
    fontScale: 100,
    reducedMotion: false,
    backgroundImage: '',
    backgroundDim: 45,
  },
  timer: {
    defaultMode: 'pomodoro' as const,
    pomodoro: {
      focusMinutes: 25,
      shortBreakMinutes: 5,
      longBreakMinutes: 15,
      rounds: 4,
      autoStart: true,
    } as PomodoroConfig,
    alarmSound: 'glocke',
    alarmVolume: 70,
    ticking: false,
    soundMixId: '',
    environment: 'minimal-dark',
    gapThresholdSeconds: 120,
    environmentAnimations: true,
    deepWorkRules: {
      strict: true,
      hideSidebar: true,
      disableAnimations: true,
      rules: [
        'Handy in einen anderen Raum legen',
        'Nur eine Lernaufgabe gleichzeitig',
        'Benachrichtigungen stummschalten',
      ],
    },
  },
  goals: {
    dailyMinutes: 120,
    weeklyMinutes: 600,
    monthlyMinutes: 2400,
    activeDays: [1, 2, 3, 4, 5, 6],
  },
  planner: {
    weekdayMinutes: { '1': 240, '2': 240, '3': 240, '4': 240, '5': 240, '6': 360, '7': 0 } as Record<string, number>,
    earliestHour: 10,
    latestHour: 22,
    sessionMinutes: 50,
    breakMinutes: 10,
    bufferDays: 1,
    bufferRatio: 0.15,
    freeDays: [] as string[],
  },
  notifications: {
    enabled: true,
    timerEnd: true,
    reminders: true,
    dailyReminderTime: '18:00',
    examReminders: true,
    dueTaskReminders: true,
  },
  shortcuts: {
    enabled: true,
    toggleTimer: 'Space',
    fullscreen: 'F',
    miniTimer: 'M',
    quickNote: 'N',
    newTask: 'T',
    search: 'Ctrl+K',
    close: 'Escape',
  },
  focusRules: {
    shield: true,
    strictMode: false,
    rules: [
      'Handy in einen anderen Raum legen',
      'Nur eine Lernaufgabe gleichzeitig',
      'Benachrichtigungen stummschalten',
    ],
  },
  gamification: {
    enabled: true,
    xpPerFocusMinute: 2,
    xpPerTask: 25,
    xpPerGoal: 40,
    xpPerCardReview: 2,
    xpPerAchievement: 50,
    coinsPerFocusMinute: 0.1,
    showLevelUp: true,
  },
  privacy: {
    ollamaEnabled: false,
    ollamaUrl: 'http://localhost:11434',
    ollamaModel: 'llama3.2',
  },
  sounds: {
    masterVolume: 60,
    activeMix: {} as Record<string, number>,
    muted: false,
  },
  backups: {
    autoDaily: true,
    keepCount: 14,
    lastBackupAt: '',
  },
  dashboard: {
    layout: [] as { id: string; visible: boolean; size: 'sm' | 'md' | 'lg' }[],
  },
  extension: {
    token: '',
  },
  habits: {
    vacationMode: false,
    vacationFrom: '',
    vacationTo: '',
  },
};

export type SettingsShape = typeof DEFAULT_SETTINGS;

export function deepMerge<T>(base: T, patch: unknown): T {
  if (patch === null || patch === undefined) return base;
  if (Array.isArray(base) || Array.isArray(patch)) return (patch as T) ?? base;
  if (typeof base === 'object' && base !== null && typeof patch === 'object') {
    const result: Record<string, unknown> = { ...(base as Record<string, unknown>) };
    for (const [key, value] of Object.entries(patch as Record<string, unknown>)) {
      if (key in result) {
        result[key] = deepMerge((result as Record<string, unknown>)[key], value);
      } else {
        result[key] = value;
      }
    }
    return result as T;
  }
  return (patch as T) ?? base;
}

export function getSettings(): SettingsShape {
  const db = getDb();
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
  let result = structuredClone(DEFAULT_SETTINGS) as SettingsShape;
  for (const row of rows) {
    if (row.key in result) {
      try {
        result = deepMerge(result, { [row.key]: safeJson(row.value, {}) });
      } catch {
        // Ungültige gespeicherte Werte ignorieren und Standard behalten.
      }
    }
  }
  return result;
}

export function getSetting<K extends keyof SettingsShape>(key: K): SettingsShape[K] {
  return getSettings()[key];
}

export function setSetting<K extends keyof SettingsShape>(key: K, value: unknown): SettingsShape[K] {
  const db = getDb();
  const current = getSettings()[key];
  const merged = deepMerge(current, value);
  db.prepare(
    `INSERT INTO settings (key, value, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
  ).run(key, JSON.stringify(merged), nowIso());
  return merged;
}

export function updateSettings(patch: Record<string, unknown>): SettingsShape {
  for (const [key, value] of Object.entries(patch)) {
    if (key in DEFAULT_SETTINGS) {
      setSetting(key as keyof SettingsShape, value);
    }
  }
  return getSettings();
}
