export interface PomodoroConfig {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  rounds: number;
  autoStart: boolean;
}

export interface AppSettings {
  general: {
    startPage: string;
    weekStartsOn: number;
    confirmDelete: boolean;
    onboardingDone: boolean;
  };
  profile: {
    name: string;
    avatar: string;
    title: string;
  };
  appearance: {
    theme: 'dark' | 'light' | 'amoled';
    accent: string;
    colorScheme: 'indigo' | 'emerald' | 'amber' | 'rose' | 'sky' | 'violet';
    fontScale: number;
    reducedMotion: boolean;
    backgroundImage: string;
    backgroundDim: number;
  };
  timer: {
    defaultMode: 'pomodoro' | 'countdown' | 'stopwatch' | 'flowtime' | 'deep_work';
    pomodoro: PomodoroConfig;
    alarmSound: string;
    alarmVolume: number;
    ticking: boolean;
    soundMixId: string;
    environment: string;
    gapThresholdSeconds: number;
    environmentAnimations?: boolean;
    deepWorkRules: {
      strict: boolean;
      hideSidebar: boolean;
      disableAnimations: boolean;
      rules: string[];
    };
  };
  goals: {
    dailyMinutes: number;
    weeklyMinutes: number;
    monthlyMinutes: number;
    activeDays: number[];
  };
  planner: {
    weekdayMinutes: Record<string, number>;
    earliestHour: number;
    latestHour: number;
    sessionMinutes: number;
    breakMinutes: number;
    bufferDays: number;
    bufferRatio: number;
    freeDays: string[];
  };
  notifications: {
    enabled: boolean;
    timerEnd: boolean;
    reminders: boolean;
    dailyReminderTime: string;
    examReminders: boolean;
    dueTaskReminders: boolean;
  };
  shortcuts: {
    enabled: boolean;
    toggleTimer: string;
    fullscreen: string;
    miniTimer: string;
    quickNote: string;
    newTask: string;
    search: string;
    close: string;
  };
  focusRules: {
    shield: boolean;
    strictMode: boolean;
    rules: string[];
  };
  gamification: {
    enabled: boolean;
    xpPerFocusMinute: number;
    xpPerTask: number;
    xpPerGoal: number;
    xpPerCardReview: number;
    xpPerAchievement: number;
    coinsPerFocusMinute: number;
    showLevelUp: boolean;
  };
  privacy: {
    ollamaEnabled: boolean;
    ollamaUrl: string;
    ollamaModel: string;
  };
  sounds: {
    masterVolume: number;
    activeMix: Record<string, number>;
    muted: boolean;
  };
  backups: {
    autoDaily: boolean;
    keepCount: number;
    lastBackupAt: string;
  };
  dashboard: {
    layout: { id: string; visible: boolean; size: 'sm' | 'md' | 'lg' }[];
  };
  extension: {
    token: string;
  };
  habits: {
    vacationMode: boolean;
    vacationFrom: string;
    vacationTo: string;
  };
  [key: string]: unknown;
}

export const DEFAULT_UI_SETTINGS: AppSettings = {
  general: { startPage: '/', weekStartsOn: 1, confirmDelete: true, onboardingDone: false },
  profile: { name: 'Lernender', avatar: '', title: 'Fokus-Neuling' },
  appearance: {
    theme: 'dark',
    accent: '#818CF8',
    colorScheme: 'indigo',
    fontScale: 100,
    reducedMotion: false,
    backgroundImage: '',
    backgroundDim: 55,
  },
  timer: {
    defaultMode: 'pomodoro',
    pomodoro: { focusMinutes: 25, shortBreakMinutes: 5, longBreakMinutes: 15, rounds: 4, autoStart: true },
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
      rules: ['Handy in einen anderen Raum legen', 'Nur eine Lernaufgabe gleichzeitig', 'Benachrichtigungen stummschalten'],
    },
  },
  goals: { dailyMinutes: 120, weeklyMinutes: 600, monthlyMinutes: 2400, activeDays: [1, 2, 3, 4, 5, 6] },
  planner: {
    weekdayMinutes: { '1': 240, '2': 240, '3': 240, '4': 240, '5': 240, '6': 360, '7': 0 },
    earliestHour: 10,
    latestHour: 22,
    sessionMinutes: 50,
    breakMinutes: 10,
    bufferDays: 1,
    bufferRatio: 0.15,
    freeDays: [],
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
    rules: ['Handy in einen anderen Raum legen', 'Nur eine Lernaufgabe gleichzeitig', 'Benachrichtigungen stummschalten'],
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
  privacy: { ollamaEnabled: false, ollamaUrl: 'http://localhost:11434', ollamaModel: 'llama3.2' },
  sounds: { masterVolume: 60, activeMix: {}, muted: false },
  backups: { autoDaily: true, keepCount: 14, lastBackupAt: '' },
  extension: { token: '' },
  habits: { vacationMode: false, vacationFrom: '', vacationTo: '' },
  dashboard: { layout: [] },
};

export const COLOR_SCHEMES: { id: AppSettings['appearance']['colorScheme']; label: string; accent: string; colors: string[] }[] = [
  { id: 'indigo', label: 'Indigo', accent: '#818CF8', colors: ['#818CF8', '#34D399', '#FBBF24', '#F472B6', '#38BDF8'] },
  { id: 'violet', label: 'Violett', accent: '#A78BFA', colors: ['#A78BFA', '#38BDF8', '#34D399', '#FBBF24', '#F472B6'] },
  { id: 'emerald', label: 'Smaragd', accent: '#34D399', colors: ['#34D399', '#38BDF8', '#FBBF24', '#F472B6', '#A78BFA'] },
  { id: 'sky', label: 'Himmelblau', accent: '#38BDF8', colors: ['#38BDF8', '#818CF8', '#34D399', '#FBBF24', '#F472B6'] },
  { id: 'amber', label: 'Bernstein', accent: '#FBBF24', colors: ['#FBBF24', '#818CF8', '#34D399', '#F472B6', '#38BDF8'] },
  { id: 'rose', label: 'Rosé', accent: '#FB7185', colors: ['#FB7185', '#818CF8', '#34D399', '#FBBF24', '#38BDF8'] },
];

export const ACCENT_PRESETS = [
  '#818CF8', '#A78BFA', '#C084FC', '#F472B6', '#FB7185', '#F97316',
  '#FBBF24', '#A3E635', '#34D399', '#2DD4BF', '#38BDF8', '#60A5FA',
];

export type DeepPartial<T> = {
  [K in keyof T]?: T[K] extends (infer U)[]
    ? U[]
    : T[K] extends Record<string, unknown>
      ? DeepPartial<T[K]>
      : T[K];
};

export function mergeSettings(base: AppSettings, patch: unknown): AppSettings {
  if (!patch || typeof patch !== 'object') return base;
  const result: Record<string, unknown> = { ...base };
  for (const [key, value] of Object.entries(patch as Record<string, unknown>)) {
    const current = result[key];
    if (Array.isArray(current) || Array.isArray(value)) {
      result[key] = value;
    } else if (current && typeof current === 'object' && value && typeof value === 'object') {
      const nested: Record<string, unknown> = { ...(current as Record<string, unknown>) };
      for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
        if (v && typeof v === 'object' && !Array.isArray(v) && nested[k] && typeof nested[k] === 'object' && !Array.isArray(nested[k])) {
          nested[k] = { ...(nested[k] as Record<string, unknown>), ...(v as Record<string, unknown>) };
        } else {
          nested[k] = v;
        }
      }
      result[key] = nested;
    } else if (value !== undefined) {
      result[key] = value;
    }
  }
  return result as AppSettings;
}

export function normalizeSettings(raw: unknown): AppSettings {
  return mergeSettings(structuredClone(DEFAULT_UI_SETTINGS), raw);
}
