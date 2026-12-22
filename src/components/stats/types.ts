export interface DailyStat {
  date: string;
  minutes: number;
  seconds: number;
  sessions: number;
  plannedMinutes: number;
  concentrationAvg: number | null;
}

export interface ModuleStat {
  moduleId: string | null;
  name: string;
  color: string;
  minutes: number;
  sessions: number;
  concentrationAvg: number | null;
  concentrationCount: number;
}

export interface HourDistributionItem {
  hour: number;
  minutes: number;
  sessions: number;
  avgConcentration: number | null;
  concentrationCount: number;
}

export interface DurationBucket {
  id: string;
  label: string;
  minMinutes: number;
  maxMinutes: number | null;
  minutes: number;
  sessions: number;
  avgConcentration: number | null;
  concentrationCount: number;
}

export interface SemesterOption {
  id: string;
  name: string;
  startDate: string;
  endDate: string;
  archived: boolean;
}

export interface StatsOverview {
  range: { from: string; to: string; days: number };
  metrics: {
    focusSeconds: number;
    focusMinutes: number;
    sessionCount: number;
    avgSessionMinutes: number;
    longestSessionMinutes: number;
    avgDailyMinutes: number;
    activeDays: number;
    goalsReachedDays: number;
    totalBreakSeconds: number;
    distractions: number;
    cancelledSessions: number;
    plannedMinutes: number;
    concentrationAvg: number | null;
    ratedSessions: number;
    goalRatePercent: number;
  };
  totals: {
    totalFocusSeconds: number;
    totalFocusMinutes: number;
    totalSessions: number;
    activeDays: number;
    currentStreak: number;
    longestStreak: number;
    goalsReached: number;
  };
  goals: { dailyMinutes: number; weeklyMinutes: number; monthlyMinutes: number };
  goalProgress: {
    todayMinutes: number;
    weekMinutes: number;
    monthMinutes: number;
    todaySeconds: number;
    weekSeconds: number;
    monthSeconds: number;
  };
  daily: DailyStat[];
  dailyByModule: { date: string; moduleId: string | null; name: string; color: string; minutes: number }[];
  byModule: ModuleStat[];
  byTopic: { topicId: string; name: string; minutes: number; sessions: number }[];
  byTask: { taskId: string; title: string; minutes: number; sessions: number }[];
  byMethod: { method: string; minutes: number; sessions: number }[];
  byMode: { mode: string; minutes: number; sessions: number }[];
  hourDistribution: HourDistributionItem[];
  weekdayHours: { weekday: number; hour: number; minutes: number }[];
  durationBuckets: DurationBucket[];
  filters: {
    modules: { id: string; name: string; color: string; archived: boolean; targetMinutes: number }[];
    tasks: { id: string; title: string }[];
    topics: { id: string; name: string }[];
    semesters: SemesterOption[];
    earliestDate: string | null;
  };
}

export type InsightTone = 'info' | 'success' | 'warning' | 'neutral';

export interface Insight {
  id: string;
  title: string;
  text: string;
  tone: InsightTone;
  basis: string;
}

export interface InsightsResponse {
  insights: Insight[];
  hasEnoughData: boolean;
}

export interface StatsReport {
  type: 'weekly' | 'monthly';
  title: string;
  from: string;
  to: string;
  metrics: StatsOverview['metrics'];
  previous: { focusMinutes: number; sessionCount: number; activeDays: number; from: string; to: string };
  byModule: ModuleStat[];
  daily: DailyStat[];
  insights: Insight[];
  generatedAt: string;
}

export interface ReportsResponse {
  weekly: StatsReport;
  monthly: StatsReport;
}

export interface TimelineSession {
  id: string;
  startAt: string;
  endAt: string;
  focusSeconds: number;
  breakSeconds: number;
  moduleName: string | null;
  color: string;
  mode: string;
  taskTitle: string | null;
  goal: string;
}

export interface TimelineResponse {
  date: string;
  sessions: TimelineSession[];
  breaksSeconds: number;
  totalFocusSeconds: number;
}

export interface JournalEntry {
  id: string;
  moduleId: string | null;
  moduleName: string | null;
  moduleColor: string | null;
  taskId: string | null;
  taskTitle: string | null;
  mode: string;
  method: string;
  goal: string;
  note: string;
  focusSeconds: number;
  breakSeconds: number;
  pauseSeconds: number;
  concentration: number | null;
  success: number | null;
  difficulty: number | null;
  satisfaction: number | null;
  learned: string;
  repeatText: string;
  distractionText: string;
  nextStep: string;
  startedAt: string;
  endedAt: string | null;
  journaledAt: string | null;
}

export interface JournalResponse {
  entries: JournalEntry[];
  total: number;
  limit: number;
  offset: number;
  stats: {
    journalCount: number;
    avgConcentration: number | null;
    avgSatisfaction: number | null;
    avgSuccess: number | null;
  };
}

export type RangePreset =
  | 'today'
  | 'yesterday'
  | 'last7'
  | 'last30'
  | 'thisWeek'
  | 'thisMonth'
  | 'thisSemester'
  | 'thisYear'
  | 'all'
  | 'custom';

export interface StatsFilterValues {
  moduleId: string;
  taskId: string;
  topicId: string;
}
