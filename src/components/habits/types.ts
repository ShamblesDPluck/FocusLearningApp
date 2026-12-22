export type HabitType = 'study_minutes' | 'sessions' | 'tasks_done' | 'cards_reviewed' | 'module_days' | 'manual';
export type HabitPeriod = 'daily' | 'weekly' | 'monthly';

export interface HabitCalendarCell {
  value: number;
  target: number;
  completed: boolean;
  partial: boolean;
  rest: boolean;
  future: boolean;
  vacation: boolean;
  manual: boolean;
}

export interface HabitProgress {
  id: string;
  name: string;
  description: string;
  type: HabitType;
  targetValue: number;
  period: HabitPeriod;
  moduleId: string | null;
  weekdays: number[];
  restDays: number[];
  color: string;
  icon: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
  todayValue: number;
  todayTarget: number;
  todayCompleted: boolean;
  todayRest: boolean;
  todayVacation: boolean;
  periodValue: number;
  periodTarget: number;
  periodCompleted: boolean;
  periodLabel: string;
  periodStart: string;
  periodEnd: string;
  periodManual: boolean;
  streak: number;
  bestStreak: number;
  calendar: Record<string, HabitCalendarCell>;
}

export interface HabitsOverview {
  month: string;
  monthLabel: string;
  today: string;
  modules: { id: string; name: string; color: string; archived: boolean }[];
  vacationMode: boolean;
  vacationFrom: string;
  vacationTo: string;
  summary: {
    activeCount: number;
    completedToday: number;
    bestStreak: number;
    completionsThisMonth: number;
  };
  habits: HabitProgress[];
}

export interface GoalView {
  id: string;
  title: string;
  scope: string;
  targetMinutes: number;
  moduleId: string | null;
  moduleName: string | null;
  moduleColor: string | null;
  active: boolean;
  investedMinutes: number;
  progressPercent: number;
  createdAt: string;
  updatedAt: string;
}

export interface GoalsResponse {
  goals: GoalView[];
  standardProgress: {
    todayMinutes: number;
    weekMinutes: number;
    monthMinutes: number;
  };
}

export const HABIT_TYPE_LABELS: Record<HabitType, string> = {
  study_minutes: 'Lernzeit (Minuten)',
  sessions: 'Abgeschlossene Lernsitzungen',
  tasks_done: 'Erledigte Aufgaben',
  cards_reviewed: 'Wiederholte Karteikarten',
  module_days: 'Aktive Lerntage',
  manual: 'Manuelle Bestätigung',
};

export const HABIT_TYPE_SHORT: Record<HabitType, string> = {
  study_minutes: 'Lernzeit',
  sessions: 'Sitzungen',
  tasks_done: 'Aufgaben',
  cards_reviewed: 'Karteikarten',
  module_days: 'Lerntage',
  manual: 'Manuell',
};

export const HABIT_UNIT: Record<HabitType, string> = {
  study_minutes: 'Min.',
  sessions: 'Sitzungen',
  tasks_done: 'Aufgaben',
  cards_reviewed: 'Karten',
  module_days: 'Tage',
  manual: 'Bestätigung(en)',
};

export const HABIT_PERIOD_LABELS: Record<HabitPeriod, string> = {
  daily: 'Täglich',
  weekly: 'Wöchentlich',
  monthly: 'Monatlich',
};

export const HABIT_PERIOD_ADVERB: Record<HabitPeriod, string> = {
  daily: 'pro Tag',
  weekly: 'pro Woche',
  monthly: 'pro Monat',
};

export const HABIT_PERIOD_STREAK_UNIT: Record<HabitPeriod, string> = {
  daily: 'Tage',
  weekly: 'Wochen',
  monthly: 'Monate',
};

export function isAutoHabit(type: HabitType): boolean {
  return type !== 'manual';
}

export function formatHabitNumber(value: number): string {
  const rounded = Math.round(value * 10) / 10;
  return rounded.toLocaleString('de-DE', { maximumFractionDigits: 1 });
}
